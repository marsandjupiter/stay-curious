import unittest
from datetime import datetime,timezone
from scripts.validate_jobs import validate

NOW=datetime(2030,1,2,12,tzinfo=timezone.utc)
def row(**kw):
    r=dict(record_id='TEST-1',ats='example',board='fictional',requisition_id='101',company='Fictional Example',title='Example Role',application_url='https://example.com/jobs/101',original_published_at='2030-01-02T01:00:00Z',publication_evidence_url='https://example.com/jobs/101',publication_evidence_kind='verified_original',listing_status='Open',eligibility='Eligible',fit_score='85')
    r.update(kw); return r
class TestValidation(unittest.TestCase):
    def test_valid(self): self.assertEqual(validate([row()],24,NOW),[])
    def test_cutoff(self): self.assertEqual(validate([row(original_published_at='2030-01-01T12:00:00Z')],24,NOW),[])
    def test_old(self): self.assertTrue(validate([row(original_published_at='2030-01-01T11:59:59Z')],24,NOW))
    def test_future(self): self.assertTrue(validate([row(original_published_at='2030-01-02T12:00:01Z')],24,NOW))
    def test_date_only(self): self.assertTrue(validate([row(original_published_at='2030-01-02')],24,NOW))
    def test_update_only(self): self.assertTrue(validate([row(publication_evidence_kind='updated_at')],24,NOW))
    def test_duplicate_ats(self): self.assertTrue(validate([row(record_id='TEST-2')],24,NOW,[row()]))
    def test_duplicate_url(self): self.assertTrue(validate([row(record_id='TEST-2',ats='',board='',requisition_id='',application_url='https://example.com/jobs/101?utm_source=test')],24,NOW,[row()]))
    def test_invalid_score(self):
        for score in ('NaN','inf','101','-1','unknown'): self.assertTrue(validate([row(fit_score=score)],24,NOW))
    def test_invalid_url(self): self.assertTrue(validate([row(application_url='javascript:alert(1)')],24,NOW))
    def test_closed(self): self.assertTrue(validate([row(listing_status='Closed')],24,NOW))
