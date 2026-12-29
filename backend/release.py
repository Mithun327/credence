"""Deployment settings. Import after storage loads the private environment."""
import os,re,ipaddress
from urllib.parse import urlsplit
from security import email_address

def production():
    return os.getenv('CREDENCE_ENV','local')=='production'

def lab_enabled():
    # Public web servers never accept runnable payloads. This release has
    # not been certified for untrusted execution. Local practice is opt-out.
    return not production() and os.getenv('CREDENCE_LAB_ENABLED','true').lower()=='true'

def signups():
    return os.getenv('CREDENCE_SIGNUPS','closed' if production() else 'open')

def invited():
    return {email_address(v.strip()) for v in os.getenv('CREDENCE_BETA_EMAILS','').split(',') if v.strip()}

def validate():
    if os.getenv('CREDENCE_ENV','local') not in ('local','production'):
        raise RuntimeError('CREDENCE_ENV must be local or production.')
    if signups() not in ('open','closed','google_beta'):
        raise RuntimeError('Invalid CREDENCE_SIGNUPS setting.')
    if signups()=='google_beta' and (not os.getenv('GOOGLE_CLIENT_ID','').strip() or not invited()):
        raise RuntimeError('Google beta needs GOOGLE_CLIENT_ID and CREDENCE_BETA_EMAILS.')
    if os.getenv('CREDENCE_LAB_ENABLED','false').lower() not in ('true','false'):
        raise RuntimeError('CREDENCE_LAB_ENABLED must be true or false.')
    if not production():return
    if os.getenv('CREDENCE_LAB_ENABLED','false').lower()=='true':
        raise RuntimeError('Runnable execution is disabled in public production in this release.')
    if os.getenv('CREDENCE_DB_MODE','postgres')!='postgres' or not os.getenv('DATABASE_URL','').strip():
        raise RuntimeError('Deployment requires PostgreSQL.')
    if not os.getenv('PUBLIC_ORIGIN') and os.getenv('RENDER')=='true':
        external=os.getenv('RENDER_EXTERNAL_URL','')
        if not re.fullmatch(r'https://[a-z0-9][a-z0-9-]*[.]onrender[.]com',external):
            raise RuntimeError('Check the Render HTTPS origin.')
        os.environ['PUBLIC_ORIGIN']=external
    origin=os.getenv('PUBLIC_ORIGIN','')
    if not re.fullmatch(r'https://[a-z0-9.-]+',origin) or '.' not in origin or '..' in origin:
        raise RuntimeError('Set PUBLIC_ORIGIN to https://your.domain without a path or trailing slash.')
    if os.getenv('SITE_DOMAIN',urlsplit(origin).hostname)!=urlsplit(origin).hostname:
        raise RuntimeError('SITE_DOMAIN must match PUBLIC_ORIGIN.')
    if os.getenv('CREDENCE_TEST_OUTBOX'):
        raise RuntimeError('Disable the test outbox before deployment.')
    if signups()=='open' and not (os.getenv('REQUIRE_EMAIL_VERIFICATION','').lower()=='true' and os.getenv('SMTP_HOST') and os.getenv('SMTP_FROM')):
        raise RuntimeError('Open production signup requires email verification and SMTP.')
    for key in ('CREDENCE_ADMIN_IDS','CREDENCE_ASSESSOR_IDS'):
        if os.getenv(key) and any(not re.fullmatch('[1-9][0-9]*',n.strip()) for n in os.environ[key].split(',')):
            raise RuntimeError('Check numeric IDs in '+key)

def client_ip(handler):
    # Only enable with an isolated upstream and an overwriting proxy.
    if production() and os.getenv('CREDENCE_PROXY')=='caddy':
        try:return str(ipaddress.ip_address(handler.headers.get('X-Real-IP','')))
        except ValueError:pass
    return handler.client_address[0]

if __name__=='__main__':
    from dotenv import load_dotenv
    from pathlib import Path
    load_dotenv(Path(__file__).resolve().parent.parent/'.env')
    validate()
    print('Settings valid |', 'production' if production() else 'local','| registration',signups())
