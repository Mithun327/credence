from http.server import BaseHTTPRequestHandler, HTTPServer
import json,os
class Handler(BaseHTTPRequestHandler):
    def reply(self,status,value):
        body=json.dumps(value).encode()
        self.send_response(status)
        self.send_header('Content-Type','application/json')
        self.send_header('Content-Length',str(len(body)))
        self.end_headers()
        self.wfile.write(body)
    def do_GET(self):
        if self.path=='/status':return self.reply(200,{'ready':True})
        self.reply(404,{})
    def do_POST(self):
        if self.path=='/items':
            data=json.loads(self.rfile.read(int(self.headers['Content-Length'])))
            return self.reply(201,{'saved':data['name']})
        self.reply(404,{})
HTTPServer(('127.0.0.1',int(os.getenv('PORT','8080'))),Handler).serve_forever()
