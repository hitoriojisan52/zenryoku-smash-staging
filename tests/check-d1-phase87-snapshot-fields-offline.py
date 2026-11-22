#!/usr/bin/env python3
"""Phase87 fictional GAS 8-tab coordinates / D1 candidate 9-table field audit."""
from __future__ import annotations

import copy
import importlib.util
from pathlib import Path
import sqlite3
import tempfile

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "d1-staging/phase87/fictional_snapshot_field_parity.py"
SCHEMA = ROOT / "d1-staging/migrations/0002_business_skeleton.sql"
GAS = ROOT / "gas-staging/コード.gs"
spec=importlib.util.spec_from_file_location("phase87_parity",SRC)
mod=importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)
PID="SYN-P87"
VALUES={
 "出欠回答":(PID,"SYN-A","架空参加者","カクウ","member",1,"",1,"SYN-DUTY"),
 "集金記録":(PID,"SYN-A",0,1,"SYN-DUTY","SYN-TIME"),
 "現金確認記録":(PID,"2026-11-23","{}",0,0,0,1,"SYN-DUTY","SYN-TIME"),
 "試合セッション":(PID,"SYN-REV",1,1,"SYN-TIME"),
 "試合版管理":("SYN-REV",PID,"ready",'{"stage":"synthetic"}',"a"*64,
                 "SYN-MATCH-OP","SYN-TIME",1,1),
 "試合操作履歴":("SYN-MATCH-OP",PID,"SYN-DUTY","generate",1,"SYN-TIME","SYN-REV"),
 "閲覧リンク":("SYN-TOKEN-HASH",PID,"SYN-EXPIRES",None,"SYN-DUTY","SYN-TIME"),
 "ビジター申請":("SYN-REQUEST",PID,"SYN-V","架空申請","カクウ","",
             "SYN-DUTY","approved",1,"SYN-TIME",None,None,"SYN-V-OP"),
}
LEDGER={
 "date":"2026-11-23","label":"架空会計","income":0,"expense":0,
 "balance":0,"confirmedBy":"","rowId":"SYN-LEDGER","kind":"practice",
 "practiceId":PID,"status":"open","version":1,"adjustment":0,
 "item":"","payee":"","receiptFileId":"SYN-DRIVE-REF","createdBy":"SYN-DUTY",
}


def synthetic():
    con=sqlite3.connect(":memory:")
    con.execute("PRAGMA foreign_keys=ON")
    con.executescript(SCHEMA.read_text())
    con.execute("""INSERT INTO practices(practice_id,practice_date,place,start_time,
      end_time,hours,enabled,remark,version)
      VALUES(?,'2026-11-23','架空体育館','18:00','21:00',3,1,'',1)""",(PID,))
    snapshot={
      "schema":1,"practiceId":PID,
      "schedule":[PID,"2026-11-23","架空体育館","18:00","21:00",3,1,"",1],
      "ledgerBefore":[dict(LEDGER)],"ledgerRemoved":[dict(LEDGER)],
      "targets":{},
    }
    for number,(name,(table,cols,_,_)) in enumerate(mod.FIELDS.items(),start=2):
        vals=VALUES[name]
        assert len(cols)==len(vals),(name,len(cols),len(vals))
        sql=('INSERT INTO "'+table+'" ('+','.join('"'+c+'"' for c in cols)+') VALUES('
             + ','.join('?' for _ in vals)+')')
        con.execute(sql,vals)
        snapshot["targets"][name]=[{"rowNumber":number,"cells":list(vals)}]
    cols=[field for _,field in mod.LEDGER_FIELDS]
    con.execute('INSERT INTO ledger_rows ('+','.join('"'+c+'"' for c in cols)+') '
                'VALUES('+','.join('?' for _ in cols)+')',tuple(LEDGER[k] for k,_ in mod.LEDGER_FIELDS))
    con.commit()
    return con,snapshot


def run():
    gas=GAS.read_text()
    for marker in (
        "var SCHEDULE_DELETE_TABS_=[",
        "function scheduleDeleteTargets_(ss,id)",
        "items.push({rowNumber:i+2,cells:row});",
        "ledgerRemoved:plan.ledgerRemoved,ledgerBefore:plan.ledgerBefore,",
        "targets:plan.targets",
        "function matchDeletePlan_(ss,practiceId)",
        "if(str_(row[1])===practiceId&&!str_(row[3]))links.push({rowNumber:i+2,cells:row});",
    ):
        assert marker in gas, ("GAS source contract changed",marker)
    assert len(mod.FIELDS)==8
    assert len(mod.LEDGER_FIELDS)==16
    con,snapshot=synthetic()
    before=con.total_changes
    normal=mod.examine(con,PID,snapshot)
    assert normal["read_only"] and normal["synthetic_only"]
    assert not normal["real_go"] and not normal["delete_go"]
    assert not normal["restore_go"] and not normal["pii_access"]
    assert all(row["candidate"]==row["archived"]==1 for row in normal["table_counts"].values())
    assert "GUEST_LINK_REVOCATION_INCOMPLETE" in normal["findings"]
    assert "LEDGER_PHYSICAL_ROW_COORDINATES_NOT_PRESERVED" in normal["findings"]
    assert "SCHEDULE_ROW_NUMBER_NOT_RECORDED" in normal["findings"]
    assert not any("IDENTITY_MISMATCH" in k or "EXACT_CELLS_MISMATCH" in k
                   or "LEDGER_EXACT_FIELDS_MISMATCH" in k for k in normal["findings"])
    assert con.total_changes==before

    tamper=copy.deepcopy(snapshot)
    tamper["targets"]["出欠回答"][0]["cells"][2]="別の名前"
    assert "SOURCE_CANDIDATE_EXACT_CELLS_MISMATCH:attendances" in mod.examine(con,PID,tamper)["findings"]
    tamper=copy.deepcopy(snapshot)
    tamper["targets"]["出欠回答"][0]["cells"][5]=True  # Sheets bool is NOT D1 integer 1
    assert "SOURCE_CANDIDATE_EXACT_CELLS_MISMATCH:attendances" in mod.examine(con,PID,tamper)["findings"]
    tamper=copy.deepcopy(snapshot)
    tamper["targets"]["集金記録"][0]["cells"][1]="SYN-OTHER"
    assert "SOURCE_CANDIDATE_IDENTITY_MISMATCH:payments" in mod.examine(con,PID,tamper)["findings"]
    tamper=copy.deepcopy(snapshot)
    tamper["targets"]["試合版管理"][0]["cells"][7]=2
    assert "SOURCE_CANDIDATE_IDENTITY_MISMATCH:match_revision_chunks" in mod.examine(con,PID,tamper)["findings"]
    tamper=copy.deepcopy(snapshot)
    del tamper["targets"]["ビジター申請"]
    assert "GAS_EIGHT_TAB_COVERAGE_MISMATCH" in mod.examine(con,PID,tamper)["findings"]
    tamper=copy.deepcopy(snapshot)
    tamper["targets"]["現金確認記録"][0]["rowNumber"]=1
    assert "SOURCE_ROW_COORDINATE_INVALID:現金確認記録" in mod.examine(con,PID,tamper)["findings"]
    tamper=copy.deepcopy(snapshot)
    tamper["targets"]["現金確認記録"].append(tamper["targets"]["現金確認記録"][0])
    assert "SOURCE_ROW_COORDINATE_DUPLICATE:現金確認記録" in mod.examine(con,PID,tamper)["findings"]
    tamper=copy.deepcopy(snapshot)
    tamper["ledgerRemoved"][0]["balance"]+=1
    assert "LEDGER_REMOVED_NOT_IDENTICAL_TO_BEFORE" in mod.examine(con,PID,tamper)["findings"]
    assert "LEDGER_EXACT_FIELDS_MISMATCH" in mod.examine(con,PID,tamper)["findings"]
    tamper=copy.deepcopy(snapshot)
    tamper["ledgerRemoved"][0]["kind"]="opening"
    assert "CONFIRMED_OR_OPENING_LEDGER_NO_GO" in mod.examine(con,PID,tamper)["findings"]
    tamper=copy.deepcopy(snapshot)
    tamper["targets"]["閲覧リンク"][0]["cells"].pop()
    assert "SOURCE_COLUMN_WIDTH_MISMATCH:閲覧リンク" in mod.examine(con,PID,tamper)["findings"]

    con.execute("UPDATE guest_links SET revoked_at_raw='SYN-REVOKED' WHERE practice_id=?",(PID,))
    con.commit()
    revoked=mod.examine(con,PID,snapshot)
    assert "GUEST_LINK_REVOCATION_INCOMPLETE" not in revoked["findings"]
    assert "GUEST_LINK_EXTERNAL_ACCESS_REVOCATION_UNVERIFIED" in revoked["findings"]
    assert "SOURCE_CANDIDATE_EXACT_CELLS_MISMATCH:guest_links" in revoked["findings"]
    con.execute("UPDATE ledger_rows SET status='confirmed' WHERE practice_id=?",(PID,))
    con.commit()
    assert "CONFIRMED_OR_OPENING_LEDGER_NO_GO" in mod.examine(con,PID,snapshot)["findings"]
    con.execute("PRAGMA query_only=ON")
    readonly=mod.examine(con,PID,snapshot)
    assert readonly["read_only"] and not readonly["real_go"]
    con.close()

    with tempfile.TemporaryDirectory() as path:
        real=sqlite3.connect(str(Path(path)/"forbidden.sqlite"))
        try: mod.examine(real,PID,snapshot)
        except ValueError: pass
        else: raise AssertionError("disk connection was not rejected")
        finally: real.close()

    con,snapshot=synthetic()
    try: mod.examine(con,"UNSAFE_REAL_ID",snapshot)
    except ValueError: pass
    else: raise AssertionError("real-ID request was not rejected")
    answer=str(mod.examine(con,PID,snapshot))
    assert "架空参加者" not in answer and "架空申請" not in answer
    assert "SYN-TOKEN-HASH" not in answer and "SYN-DRIVE-REF" not in answer
    con.close()
    print("PHASE87_GAS_8_TARGETS_9_TABLES_ROW_COORDINATES_PARITY_PASS")
    print("PHASE87_STRICT_SOURCE_COLUMN_TYPE_COUNT_LEDGER_AND_FK_CHECK_PASS")
    print("PHASE87_MATCH_KEY_GUEST_LINK_EXTERNAL_REVOCATION_NO_GO_PASS")
    print("PHASE87_MEMORY_ONLY_QUERY_ONLY_NO_PII_NO_D1_MIGRATION_PASS")


if __name__=="__main__":
    run()
