import tempfile
import unittest
from unittest.mock import patch
import subprocess
import sys
from pathlib import Path
from governor import *
class GovernorTests(unittest.TestCase):
    def setUp(self):
        self.t=tempfile.TemporaryDirectory();self.addCleanup(self.t.cleanup)
        self.r=make_receiver(Path(self.t.name),Path(__file__).with_name('dictionary.json'));self.g=Governor(self.r)
        self.ready=self.g.respond({'protocol':VERSION,'type':'hello'});self.nonce=self.ready['nonce']
        self.packet=loads(Path(__file__).with_name('echo-packet.json').read_text());self.request=execution(self.packet,confirmed=True)
    def active(self):return self.g.respond({'protocol':VERSION,'type':'accept','nonce':self.nonce})
    def frame(self):return {'protocol':VERSION,'type':'execute','nonce':self.nonce,'request':self.request}
    def test_handshake_required(self):
        with self.assertRaises(UcpError):self.g.respond(self.frame())
        self.active();res=self.g.respond(self.frame());self.assertEqual(res['result']['status'],'ok');self.assertEqual(res['usage']['model_calls'],0)
    def test_nonce_mismatch(self):
        with self.assertRaises(UcpError):self.g.respond({'protocol':VERSION,'type':'accept','nonce':'wrong'})
    def test_ack_and_repeat(self):
        self.active();res=self.g.respond(self.frame());ack={'protocol':VERSION,'type':'ack','nonce':self.nonce,'request_id':self.request['request_id'],'result_digest':res['result_digest']}
        self.assertEqual(self.g.respond(ack)['type'],'acknowledged')
        repeated=self.g.respond(self.frame());self.assertTrue(repeated['result']['redelivery']);self.assertEqual(res['result_digest'],repeated['result_digest']);self.assertEqual(len(self.r.history()),1)
    def test_false_ack(self):
        self.active()
        with self.assertRaises(UcpError):self.g.respond({'protocol':VERSION,'type':'ack','nonce':self.nonce,'request_id':self.request['request_id'],'result_digest':'invented'})
    def test_tamper(self):
        self.active();self.request['packet']['params']['text']='tampered'
        with self.assertRaises(UcpError):self.g.respond(self.frame())
    def test_cost(self):
        u={'input_tokens':1000,'cached_input_tokens':800,'billable_output_tokens':100}
        r={'input_per_million':'2','cached_input_per_million':'0.5','output_per_million':'8','currency':'USD'}
        self.assertEqual(token_cost(u,r)['cost'],'0.0016')
        self.assertIsNone(token_cost(None,None)['cost'])
        u['cached_input_tokens']=2000
        with self.assertRaises(UcpError):token_cost(u,r)
    def test_restart_request_record(self):
        self.active();self.g.respond(self.frame());new=Governor(make_receiver(Path(self.t.name),None))
        ready=new.respond({'protocol':VERSION,'type':'hello'});nonce=ready['nonce'];new.respond({'protocol':VERSION,'type':'accept','nonce':nonce})
        f=self.frame();f['nonce']=nonce;self.assertTrue(new.respond(f)['result']['redelivery'])
    def test_manual_nonce(self):
        r=self.g.respond({'protocol':VERSION,'type':'hello','nonce':'session-001'})
        self.assertEqual(r['nonce'],'session-001')
    def test_immediate_local_activation(self):
        result=subprocess.run([sys.executable,str(Path(__file__).with_name('governor.py')),'--home',self.t.name,'--activate'],input='',capture_output=True,text=True,check=True)
        frame=loads(result.stdout.strip())
        self.assertEqual(frame['type'],'active');self.assertTrue(frame['nonce'])
    def test_deactivation_requires_new_handshake(self):
        self.active();self.g.respond(self.frame())
        msg={'protocol':VERSION,'type':'deactivate','nonce':self.nonce}
        self.assertEqual(self.g.respond(msg)['type'],'inactive')
        self.assertFalse(self.g.active);self.assertIsNone(self.g.nonce);self.assertEqual(self.g.receipts,{})
        with self.assertRaises(UcpError):self.g.respond(self.frame())
        with self.assertRaises(UcpError):self.active()
        ready=self.g.respond({'protocol':VERSION,'type':'hello'})
        self.g.respond({'protocol':VERSION,'type':'accept','nonce':ready['nonce']})
        frame=self.frame();frame['nonce']=ready['nonce']
        self.assertTrue(self.g.respond(frame)['result']['redelivery'])
    def test_controller_instances_are_independently_inactive(self):
        self.active()
        other=Governor(self.r)
        with self.assertRaises(UcpError):other.respond(self.frame())
        self.assertFalse(other.active)
    def test_offline_execution_and_replay(self):
        with patch('socket.socket.connect',side_effect=AssertionError('Network forbidden')), patch('socket.create_connection',side_effect=AssertionError('Network forbidden')):
            self.active()
            result=self.g.respond(self.frame())
            self.assertEqual(result['result']['status'],'ok')
            self.assertTrue(self.g.respond(self.frame())['result']['redelivery'])
            self.assertEqual(len(self.r.history()),1)
if __name__=='__main__':unittest.main()
