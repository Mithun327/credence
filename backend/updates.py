"""Single-process wake-up events. No message text or account data in the stream."""
import threading
import time
from collections import defaultdict
from contextlib import contextmanager

lock=threading.Condition()
listeners=defaultdict(set)

@contextmanager
def subscribe(uid):
    class Watch:
        def __init__(self):
            self.events=set()
        def wait(self):
            with lock:
                lock.wait_for(lambda: self.events,timeout=12)
                events=self.events
                self.events=set()
                return events
    watch=Watch()
    with lock: listeners[uid].add(watch)
    try:yield watch
    finally:
        with lock:
            listeners[uid].remove(watch)
            if not listeners[uid]:del listeners[uid]

def online(uid):
    with lock:
        return bool(listeners.get(uid))

def notify(event,*ids):
    with lock:
        for uid in ids or listeners:
            for watch in listeners.get(uid,()):watch.events.add(event)
        lock.notify_all()

def stream(handler,uid):
    with subscribe(uid) as watch:
        handler.send_response(200)
        handler.send_header('Content-Type','text/event-stream')
        handler.send_header('X-Accel-Buffering','no')
        handler.end_headers()
        try:
            handler.wfile.write(b'retry: 1500\ndata: ready\n\n')
            until=time.monotonic()+120
            while time.monotonic()<until:
                events=watch.wait()
                for event in events:handler.wfile.write(('data: '+event+'\n\n').encode())
                if not events:handler.wfile.write(b': ping\n\n')
        except OSError:pass

