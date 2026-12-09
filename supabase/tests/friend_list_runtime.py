"""Test only in a new local cluster using the existing audited privacy baseline."""
import argparse
from pathlib import Path

from run_privacy_runtime import Disposable, REPO

parser = argparse.ArgumentParser()
parser.add_argument('--audit-directory', type=Path, required=True)
parser.add_argument('--postgres-bin', type=Path, required=True)
args = parser.parse_args()
db = Disposable(args.audit_directory, args.postgres_bin, 17)
try:
    db.validate_tools()
    db.start()
    db.file('baseline', db.baseline)
    for migration in ['202611190001_student_privacy_foundation.sql',
                      '202611190002_student_privacy_authorization.sql',
                      '202612090001_friend_list.sql']:
        db.file(migration, (REPO / 'supabase/migrations' / migration).read_text())
    db.file('friend-list', (REPO / 'supabase/tests/friend_list.sql').read_text())
finally:
    db.stop()
