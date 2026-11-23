#!/usr/bin/env python3
"""SYNTHETIC Phase119: parameterized D1-batch-shaped SQL plan, local SQLite only.

NOT a Cloudflare D1 adapter, API handler, user-controlled signer or authorization
implementation. Prepared signatures and subject/session context MUST originate
from a future trusted server. No external services, data, migrations or keys.
The deliberately narrow plan checks SQL adjacency/rollback, not real OIDC,
cryptographic history verification, D1 read consistency or actual opening money.
"""
from __future__ import annotations

import re

IDENT = re.compile(r"^[A-Za-z0-9_-]{12,80}$")
HEX = re.compile(r"^[0-9a-f]{64}$")
COMMON = {
    "operation", "operationId", "expectedGeneration", "subjectHash",
    "actorKey", "sessionHash", "browserHash", "csrfHash", "roleEpoch",
    "now", "commitmentMac", "commitmentKeyId", "receiptMac",
    "receiptKeyId", "sealMac", "auditKeyId"
}
ADMIN_EXTRA = {
    "nextRoleEpoch", "nextSessionHash", "nextBrowserHash",
    "nextCsrfHash", "nextExpiresAt"
}
OPEN_EXTRA = {
    "previousOperationId", "previousCommitmentMac",
    "previousReceiptMac", "previousSealMac"
}


class NoGo(ValueError):
    pass


def _id(v):
    return type(v) is str and IDENT.fullmatch(v) is not None


def _hash(v):
    return type(v) is str and HEX.fullmatch(v) is not None


def build_plan(c):
    """Return ordered {tag,sql,params} for one *hypothetical* atomic batch.

    changes() guards MUST be immediately after their DML, in the SAME SQL
    connection and transaction. Caller MUST NOT split/retry steps; any failure
    means whole-batch rollback, and unknown outcomes need READ ONLY reconcile.
    """
    if type(c) is not dict or c.get("operation") not in (
        "setup.admin", "setup.opening"
    ):
        raise NoGo("SYN_P119_UNRECOGNIZED_OPERATION")
    stage = 0 if c["operation"] == "setup.admin" else 1
    if set(c) != COMMON | (ADMIN_EXTRA if stage == 0 else OPEN_EXTRA):
        raise NoGo("SYN_P119_CONTEXT_SHAPE_NO_GO")
    if type(c["expectedGeneration"]) is not int or (
        c["expectedGeneration"] != stage
    ):
        raise NoGo("SYN_P119_GENERATION_NO_GO")
    if any(not _id(c[k]) for k in (
        "operationId", "actorKey", "roleEpoch", "commitmentKeyId",
        "receiptKeyId", "auditKeyId"
    )) or any(not _hash(c[k]) for k in (
        "subjectHash", "sessionHash", "browserHash", "csrfHash",
        "commitmentMac", "receiptMac", "sealMac"
    )) or type(c["now"]) is not int or c["now"] <= 0:
        raise NoGo("SYN_P119_BAD_TRUSTED_METADATA")
    if stage == 0:
        if not all(_id(c[k]) for k in ("nextRoleEpoch",)) or (
            c["nextRoleEpoch"] == c["roleEpoch"]
        ) or any(not _hash(c[k]) for k in (
            "nextSessionHash", "nextBrowserHash", "nextCsrfHash"
        )) or c["nextSessionHash"] == c["sessionHash"] or (
            c["nextCsrfHash"] == c["csrfHash"]
        ) or type(c["nextExpiresAt"]) is not int or (
            c["nextExpiresAt"] <= c["now"]
        ):
            raise NoGo("SYN_P119_BAD_ADMIN_SESSION")
    else:
        if not _id(c["previousOperationId"]) or any(
            not _hash(c[k]) for k in (
                "previousCommitmentMac", "previousReceiptMac",
                "previousSealMac"
            )
        ):
            raise NoGo("SYN_P119_BAD_PREVIOUS_WITNESS")

    op = c["operationId"]
    subj, actor = c["subjectHash"], c["actorKey"]
    role = "bootstrap" if stage == 0 else "admin"
    steps = []

    def append(tag, sql, args):
        steps.append({"tag": tag, "sql": sql, "params": list(args)})

    def dml(tag, sql, args):
        append(tag, sql, args)
        # DO NOT interpose a SELECT, logger or additional DML. A 0-row UPDATE
        # is a successful SQL statement unless this CHECK(changed=1) fails.
        append("barrier_" + tag,
               "INSERT INTO p119_barriers(operation_id,step,changed) "
               "VALUES(?,?,changes())", (op, tag))

    preflight = """
INSERT INTO p119_barriers(operation_id,step,changed)
VALUES(?,'preflight',CASE WHEN
 (SELECT COUNT(*) FROM p116_state WHERE singleton=1 AND generation=?
    AND revision=? AND owner_subject_hash=? AND owner_actor_key=?)=1
 AND (SELECT COUNT(*) FROM p117_auth_grants)=1
 AND (SELECT COUNT(*) FROM p117_auth_grants
      WHERE subject_hash=? AND actor_key=? AND role=? AND role_epoch=?
      AND active=1)=1
 AND (SELECT COUNT(*) FROM p117_auth_sessions)=?
 AND (SELECT COUNT(*) FROM p117_auth_sessions WHERE revoked_at IS NULL)=1
 AND (SELECT COUNT(*) FROM p117_auth_sessions
      WHERE session_hash=? AND subject_hash=? AND actor_key=?
      AND browser_hash=? AND csrf_hash=? AND revoked_at IS NULL
      AND expires_at>?)=1
 AND (SELECT COUNT(*) FROM p116_commitments)=?
 AND (SELECT COUNT(*) FROM p116_audit)=?
 AND (SELECT COUNT(*) FROM p116_commitments WHERE operation_id=?)=0
"""
    pre_args = [
        op, stage, stage + 1, subj, actor,
        subj, actor, role, c["roleEpoch"], stage + 1,
        c["sessionHash"], subj, actor, c["browserHash"], c["csrfHash"],
        c["now"], stage, stage, op
    ]
    if stage == 1:
        preflight += """
 AND (SELECT COUNT(*) FROM p116_commitments
      WHERE expected_generation=0 AND operation='setup.admin'
      AND operation_id=? AND subject_hash=? AND actor_key=?
      AND commitment_mac=? AND receipt_mac=? AND seal_mac=?)=1
 AND (SELECT COUNT(*) FROM p116_audit
      WHERE operation_id=? AND result='committed')=1
"""
        pre_args.extend((
            c["previousOperationId"], subj, actor,
            c["previousCommitmentMac"], c["previousReceiptMac"],
            c["previousSealMac"], c["previousOperationId"]
        ))
    preflight += " THEN 1 ELSE 0 END)"
    append("preflight", preflight, pre_args)

    dml("state",
        "UPDATE p116_state SET generation=?,revision=revision+1 "
        "WHERE singleton=1 AND generation=? AND revision=? "
        "AND owner_subject_hash=? AND owner_actor_key=?",
        (stage+1,stage,stage+1,subj,actor))
    dml("commitment",
        "INSERT INTO p116_commitments "
        "(operation_id,operation,expected_generation,subject_hash,actor_key,"
        "commitment_mac,commitment_key_id,receipt_mac,receipt_key_id,"
        "seal_mac,audit_key_id) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
        (op,c["operation"],stage,subj,actor,c["commitmentMac"],
         c["commitmentKeyId"],c["receiptMac"],c["receiptKeyId"],
         c["sealMac"],c["auditKeyId"]))
    dml("audit",
        "INSERT INTO p116_audit(operation_id,result) VALUES(?,'committed')",
        (op,))
    if stage == 0:
        dml("grant",
            "UPDATE p117_auth_grants SET role='admin',role_epoch=? "
            "WHERE subject_hash=? AND actor_key=? AND active=1 "
            "AND role='bootstrap' AND role_epoch=?",
            (c["nextRoleEpoch"],subj,actor,c["roleEpoch"]))
        dml("revoke_session",
            "UPDATE p117_auth_sessions SET revoked_at=? "
            "WHERE session_hash=? AND subject_hash=? AND actor_key=? "
            "AND browser_hash=? AND csrf_hash=? AND revoked_at IS NULL "
            "AND expires_at>?",
            (c["now"],c["sessionHash"],subj,actor,c["browserHash"],
             c["csrfHash"],c["now"]))
        dml("new_session",
            "INSERT INTO p117_auth_sessions "
            "(session_hash,subject_hash,actor_key,browser_hash,csrf_hash,"
            "expires_at) VALUES(?,?,?,?,?,?)",
            (c["nextSessionHash"],subj,actor,c["nextBrowserHash"],
             c["nextCsrfHash"],c["nextExpiresAt"]))

    # The last guard checks the whole synthetic state/witness snapshot. It
    # does NOT perform cryptographic HMAC verification (native migration NoGo).
    end = """
INSERT INTO p119_barriers(operation_id,step,changed)
VALUES(?,'final',CASE WHEN
 (SELECT COUNT(*) FROM p116_state WHERE singleton=1 AND generation=?
    AND revision=? AND owner_subject_hash=? AND owner_actor_key=?)=1
 AND (SELECT COUNT(*) FROM p116_commitments WHERE operation_id=?
    AND operation=? AND expected_generation=? AND subject_hash=?
    AND actor_key=? AND commitment_mac=? AND receipt_mac=?
    AND seal_mac=?)=1
 AND (SELECT COUNT(*) FROM p116_audit
    WHERE operation_id=? AND result='committed')=1
 AND (SELECT COUNT(*) FROM p116_commitments)=?
 AND (SELECT COUNT(*) FROM p116_audit)=?
 AND (SELECT COUNT(*) FROM p117_auth_grants WHERE subject_hash=?
    AND actor_key=? AND role='admin' AND role_epoch=? AND active=1)=1
 AND (SELECT COUNT(*) FROM p117_auth_sessions WHERE revoked_at IS NULL)=1
"""
    end_args = [
        op,stage+1,stage+2,subj,actor,op,c["operation"],stage,
        subj,actor,c["commitmentMac"],c["receiptMac"],c["sealMac"],
        op,stage+1,stage+1,subj,actor,
        c["nextRoleEpoch"] if stage == 0 else c["roleEpoch"]
    ]
    if stage == 0:
        end += """
 AND (SELECT COUNT(*) FROM p117_auth_sessions)=2
 AND (SELECT COUNT(*) FROM p117_auth_sessions
      WHERE session_hash=? AND revoked_at=?)=1
 AND (SELECT COUNT(*) FROM p117_auth_sessions
      WHERE session_hash=? AND subject_hash=? AND actor_key=?
      AND browser_hash=? AND csrf_hash=? AND revoked_at IS NULL
      AND expires_at>?)=1
"""
        end_args.extend((
            c["sessionHash"],c["now"],c["nextSessionHash"],subj,actor,
            c["nextBrowserHash"],c["nextCsrfHash"],c["now"]
        ))
    else:
        end += """
 AND (SELECT COUNT(*) FROM p117_auth_sessions)=2
 AND (SELECT COUNT(*) FROM p117_auth_sessions
      WHERE session_hash=? AND subject_hash=? AND actor_key=?
      AND browser_hash=? AND csrf_hash=? AND revoked_at IS NULL
      AND expires_at>?)=1
"""
        end_args.extend((
            c["sessionHash"],subj,actor,c["browserHash"],
            c["csrfHash"],c["now"]
        ))
    end += " THEN 1 ELSE 0 END)"
    append("final", end, end_args)
    return steps
