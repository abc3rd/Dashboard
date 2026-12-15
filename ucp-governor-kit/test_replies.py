import copy
import subprocess
import sys
import tempfile
import unittest
import uuid
from pathlib import Path
from unittest.mock import patch
from ucp.core import canonical, UcpError
from ucp.replies import *

class ReplyTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.addCleanup(self.tmp.cleanup);self.store=ReplyStore(self.tmp.name)
        self.out=reply('ok','Your report is ready.',str(uuid.uuid4()),{'summary':'Three orders received.'},[attachment('report.txt','Three orders received.')],usage('user_supplied','example-model',1,1000,800,100))
        self.key=self.store.key('Summarize orders','orders version 1')
    def test_plain_english_and_real_asset(self):
        text=english(self.out);self.assertIn('summary: Three orders',text)
        paths=self.store.deliver(self.out);self.assertEqual(Path(paths[0]).read_text(),'Three orders received.')
        self.assertEqual(self.store.deliver(self.out),paths)
    def test_replay_offline_and_persistent(self):
        with patch('socket.create_connection',side_effect=AssertionError('Network forbidden')),patch('socket.socket.connect',side_effect=AssertionError('Network forbidden')):
            self.store.save(self.out,self.key)
            result=ReplyStore(self.tmp.name).replay(self.key)
            self.assertEqual(result['savings']['tokens_avoided'],1100)
            self.assertEqual(result['reply']['usage']['model_calls'],0)
            self.assertEqual(result['baseline_usage']['source'],'user_supplied')
            self.assertEqual(result['reply']['assets'],self.out['assets'])
    def test_unknown_usage_never_invents_savings(self):
        self.out['usage']=usage();self.store.save(self.out,self.key)
        self.assertIsNone(self.store.replay(self.key)['savings']['tokens_avoided'])
    def test_changed_context_does_not_replay(self):
        self.store.save(self.out,self.key)
        with self.assertRaises(UcpError):self.store.replay(self.store.key('Summarize orders','orders version 2'))
    def test_conflicting_request_and_binding(self):
        self.store.save(self.out,self.key);self.store.save(self.out,self.key)
        changed=copy.deepcopy(self.out);changed['message']='different'
        with self.assertRaises(UcpError):self.store.save(changed,self.key)
        changed['request_id']=str(uuid.uuid4())
        with self.assertRaises(UcpError):self.store.save(changed,self.key)
    def test_error_cannot_be_saved(self):
        self.out['status']='error'
        with self.assertRaises(UcpError):self.store.save(self.out,self.key)
    def test_assets_preflight_before_writes(self):
        bad=copy.deepcopy(self.out);bad['assets'].append(attachment('second.txt','second'));bad['assets'][1]['sha256']='wrong'
        with self.assertRaises(UcpError):self.store.deliver(bad)
        self.assertFalse((Path(self.tmp.name)/'assets').exists())
    def test_traversal_and_duplicate_names(self):
        for name in ('../secret.txt','/tmp/secret','CON.txt','name.'):
            with self.assertRaises(UcpError):attachment(name,'bad')
        self.out['assets'].append(attachment('REPORT.txt','duplicate'))
        with self.assertRaises(UcpError):validate_reply(self.out)
    def test_symlink_folder_is_refused(self):
        outside=Path(self.tmp.name)/'outside';outside.mkdir();(Path(self.tmp.name)/'assets').symlink_to(outside,target_is_directory=True)
        with self.assertRaises(UcpError):self.store.deliver(self.out)
        self.assertEqual(list(outside.iterdir()),[])
    def test_binary_delivery(self):
        self.out['assets']=[attachment('blob.bin',b'\x00\xff','application/octet-stream','base64')]
        self.assertEqual(Path(self.store.deliver(self.out)[0]).read_bytes(),b'\x00\xff')
    def test_missing_tool_hash_can_deliver_without_verification_claim(self):
        self.out['assets'][0]['sha256']=None
        self.assertEqual(Path(self.store.deliver(self.out)[0]).read_text(),'Three orders received.')
    def test_bad_usage_and_cross_model_comparison(self):
        other=usage('user_supplied','other-model',1,500,0,20)
        self.assertIsNone(comparison(self.out['usage'],other)['tokens_avoided'])
        self.out['usage']['cached_input_tokens']=1001
        with self.assertRaises(UcpError):validate_reply(self.out)
    def test_same_model_supplied_comparison_includes_all_input(self):
        current=usage('user_supplied','example-model',1,500,400,50)
        report=comparison(self.out['usage'],current)
        self.assertEqual(report['tokens_avoided'],550)
        self.assertEqual(report['current_tokens'],550)
    def test_cli_import_save_replay_deliver(self):
        path=Path(self.tmp.name)/'input.json';path.write_text(canonical(self.out));app=str(Path(__file__).with_name('reply_app.py'))
        args=[sys.executable,app,'--home',self.tmp.name,'--task','Summarize orders','--context','orders version 1']
        first=subprocess.run(args+['--input',str(path),'--save','--deliver'],capture_output=True,text=True,check=True)
        self.assertIn('Saved file:',first.stdout)
        repeat=subprocess.run(args+['--replay'],capture_output=True,text=True,check=True)
        self.assertIn('"tokens_avoided": 1100',repeat.stdout)
        self.assertIn('Your report is ready.',repeat.stdout)

if __name__=='__main__':unittest.main()
