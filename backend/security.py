"""Versioned password hashes, session/token digests, bounded request throttles, and optional SMTP."""
import hashlib
import hmac
import os
import re
import secrets
import smtplib
import ssl
import time
import threading
from email.message import EmailMessage

ITERATIONS = 600_000
EMAIL_PATTERN = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")
def email_address(value):
    email = value.strip().lower()
    if len(email)>254 or not EMAIL_PATTERN.fullmatch(email):
        raise ValueError("Enter a valid email address.")
    return email

def password_policy(password):
    if not isinstance(password,str) or not 12 <= len(password) <= 128:
        raise ValueError("Use a password of 12–128 characters.")

def hash_password(password, salt=None):
    salt = salt or secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac("sha256",password.encode(), bytes.fromhex(salt),ITERATIONS).hex()
    return salt, f"pbkdf2_sha256${ITERATIONS}${digest}"

def verify_password(password, salt, stored):
    if not isinstance(password,str) or len(password)>128:
        return False
    try:
        if stored.startswith("pbkdf2_sha256$"):
            _, raw, digest = stored.split("$")
            iterations = int(raw)
            if not 300_000 <= iterations <= 2_000_000: return False
        else:
            iterations, digest = 300_000, stored
        actual = hashlib.pbkdf2_hmac("sha256",password.encode(),bytes.fromhex(salt),iterations).hex()
        return hmac.compare_digest(actual,digest)
    except (ValueError,TypeError):
        return False

def token_digest(token):
    return hashlib.sha256(token.encode()).hexdigest()

def session_key(token):
    return "v11:" + token_digest(token)

def is_legacy_hash(stored):
    return not stored.startswith("pbkdf2_sha256$")

def email_enabled():
    return bool(os.getenv("SMTP_HOST") and os.getenv("SMTP_FROM"))

def email_required():
    return os.getenv("REQUIRE_EMAIL_VERIFICATION","false").lower()=="true"

def send_token(to, purpose, token):
    message = EmailMessage()
    message["From"] = os.environ["SMTP_FROM"]
    message["To"] = to
    message["Subject"] = "Credence — " + ("email verification" if purpose=="verify" else "password reset")
    message.set_content(f"Your one-time Credence code is:\n\n{token}\n\nEnter it in Credence within 20 minutes. Do not share it. If you did not request this, ignore this email.")
    ctx=ssl.create_default_context()
    port=int(os.getenv("SMTP_PORT","587"))
    if port==465:
        client=smtplib.SMTP_SSL(os.environ["SMTP_HOST"],port,timeout=12,context=ctx)
    else:
        client=smtplib.SMTP(os.environ["SMTP_HOST"],port,timeout=12)
    with client as smtp:
        if port!=465:
            smtp.ehlo();smtp.starttls(context=ctx);smtp.ehlo()
        if os.getenv("SMTP_USER"): smtp.login(os.environ["SMTP_USER"],os.environ["SMTP_PASSWORD"])
        smtp.send_message(message)

class Limiter:
    """Single-process fixed-window rate control; not a distributed WAF."""
    def __init__(self):
        self.items={};self.lock=threading.Lock()
    def allow(self, key, limit, seconds):
        now=time.monotonic()
        with self.lock:
            if len(self.items)>10000:
                self.items={k:v for k,v in self.items.items() if v[0]>now}
                if len(self.items)>10000 and key not in self.items:return False
            exp,count=self.items.get(key,(now+seconds,0))
            if exp<=now: exp,count=now+seconds,0
            if count>=limit:return False
            self.items[key]=(exp,count+1)
            return True

limiter=Limiter()

def create_code(c,uid,purpose):
    """Replace the previous code atomically. The caller commits after delivery."""
    token = secrets.token_hex(16)
    c.execute("""INSERT INTO auth_codes(uid,purpose,digest,expires) VALUES(?,?,?,?)
                 ON CONFLICT(uid,purpose) DO UPDATE SET digest=excluded.digest,expires=excluded.expires""",
              (uid,purpose,token_digest(token),int(time.time())+1200))
    return token
