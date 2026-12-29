"""Interview scheduling for sprint owners and submitting builders.

Each submission has one current invitation. Times are UTC epoch seconds and all
state changes require the current revision, including after cancellation.
"""
import json
import time
from urllib.parse import urlsplit

import recruitment
from sprints import SprintError, identifier, read_json
from storage import MODE

DURATIONS = (15, 30, 45, 60, 90, 120)


def create_schema(c):
    c.execute("""CREATE TABLE IF NOT EXISTS interviews (
        submission_id BIGINT PRIMARY KEY REFERENCES records(id),
        recruiter_id BIGINT NOT NULL REFERENCES users(id),
        builder_id BIGINT NOT NULL REFERENCES users(id),
        revision INTEGER NOT NULL, updated BIGINT NOT NULL,
        unread_for BIGINT, payload TEXT NOT NULL)""")
    for key in ('recruiter_id', 'builder_id'):
        c.execute(f"CREATE INDEX IF NOT EXISTS interviews_{key} ON interviews({key},updated)")


def schedule(c, uid):
    rows = c.execute("""SELECT i.*, host.name AS host_name, candidate.name AS builder_name,
                     r.data AS project FROM interviews i
                     JOIN users host ON host.id=i.recruiter_id
                     JOIN users candidate ON candidate.id=i.builder_id
                     JOIN records r ON r.id=i.submission_id
                     WHERE i.recruiter_id=? OR i.builder_id=? ORDER BY i.updated DESC, i.submission_id DESC""",
                     (uid, uid))
    result = []
    for row in rows:
        host = uid == row['recruiter_id']
        result.append({
            **json.loads(row['payload']), 'target': row['submission_id'],
            'revision': row['revision'], 'updated': row['updated'],
            'unread': uid == row['unread_for'], 'host': host,
            'person': row['builder_name'] if host else row['host_name'],
            'title': json.loads(row['project']).get('title', 'Sprint project')
        })
    return result


def note(value, limit=1000):
    if not isinstance(value, str) or len(value) > limit or '\x00' in value:
        raise SprintError(f'Use text of at most {limit} characters.')
    return value.strip()


def place(data):
    mode = data.get('mode')
    location = note(data.get('location'), 1500)
    if not location or mode not in ('Video', 'In person'):
        raise SprintError('Enter the meeting link or venue.')
    if mode == 'Video':
        try:
            url = urlsplit(location)
            valid = (url.scheme == 'https' and url.hostname and url.username is None
                     and url.password is None and not any(ch.isspace() or ord(ch)<32 for ch in location)
                     and '\\' not in location and url.port != 0)
        except ValueError:
            valid = False
        if not valid:
            raise SprintError('Use a valid HTTPS meeting link.')
    return mode, location


def overlaps(c, uid, target, starts, minutes):
    rows = c.execute("""SELECT payload FROM interviews WHERE
        (recruiter_id=? OR builder_id=?) AND submission_id<>?""", (uid, uid, target))
    for row in rows:
        item = json.loads(row['payload'])
        if item['status'] != 'Confirmed':
            continue
        begin = item['chosen']
        end = begin + item['duration']*60
        if any(t < end and t+minutes*60 > begin for t in starts):
            return True
    return False


def change(c, u, data):
    if not isinstance(data, dict):
        raise SprintError('Invalid interview request.')
    target = identifier(data.get('target'))
    if not target:
        raise SprintError('Submission not found.', 404)
    if MODE == 'sqlite':
        c.execute('BEGIN IMMEDIATE')
    sub, project = recruitment.submission_row(c, target)
    sprint = recruitment.sprint_row(c, project.get('sprint_id'))
    if not sprint or u['id'] not in (sprint['uid'], sub['uid']):
        raise SprintError('Interview unavailable.', 404)
    host_id, student_id = sprint['uid'], sub['uid']
    host = u['role'] == 'recruiter' and host_id == u['id']
    if not host and (u['role'] != 'builder' or student_id != u['id']):
        raise SprintError('This account cannot manage this invitation.', 403)
    if MODE == 'postgres':
        # Order both locks by ID so simultaneous bookings cannot double-book either participant.
        c.execute("SELECT id FROM users WHERE id IN (?,?) ORDER BY id FOR UPDATE",
                  (host_id, student_id)).fetchall()
    row = c.execute('SELECT * FROM interviews WHERE submission_id=?', (target,)).fetchone()
    old = json.loads(row['payload']) if row else {}
    action, expected = data.get('action'), data.get('revision')
    revision = row['revision'] if row else 0
    if type(expected) is not int or expected != revision:
        raise SprintError('This invitation has changed. Refresh Interviews and try again.', 409)
    if action == 'read' and row:
        c.execute('UPDATE interviews SET unread_for=NULL WHERE submission_id=? AND unread_for=?',
                  (target, u['id']))
        return
    now = int(time.time())
    status = old.get('status')
    if action == 'propose':
        if not host:
            raise SprintError('Only the sprint recruiter can propose times.', 403)
        slots = data.get('slots')
        length = data.get('duration')
        if type(length) is not int or length not in DURATIONS:
            raise SprintError('Choose a valid meeting length.')
        if (not isinstance(slots, list) or not 1 <= len(slots) <= 3 or
                any(type(t) is not int or t <= now or t > now+366*86400 for t in slots)):
            raise SprintError('Offer one to three future times within the next year.')
        slots = sorted(slots)
        if any(b-a < length*60 for a,b in zip(slots, slots[1:])):
            raise SprintError('Choose distinct, non-overlapping time slots.')
        mode, location = place(data)
        if overlaps(c, host_id, target, slots, length):
            raise SprintError('One of your proposed times conflicts with a confirmed interview.', 409)
        if status == 'Confirmed' and old['chosen']+old['duration']*60 > now:
            raise SprintError('Cancel the confirmed meeting before replacing it.', 409)
        payload = dict(status='Invited', slots=slots, duration=length, mode=mode, location=location,
                       message=note(data.get('message','')), response='', chosen=None)
    elif action in ('accept','decline','request'):
        if host:
            raise SprintError('Only the candidate can respond.', 403)
        if status != 'Invited' and not (status=='Confirmed' and action=='request' and old['chosen']>now):
            raise SprintError('This invitation no longer accepts responses.', 409)
        payload = dict(old, response=note(data.get('response','')))
        if action == 'accept':
            chosen = data.get('chosen')
            if type(chosen) is not int or chosen not in old['slots'] or chosen <= now:
                raise SprintError('Choose a future time from this invitation.')
            if any(overlaps(c, who, target, [chosen], old['duration']) for who in (host_id,student_id)):
                raise SprintError('This time is no longer available. Choose another slot or request new times.', 409)
            payload.update(status='Confirmed', chosen=chosen)
        elif action == 'request':
            if not payload['response']:
                raise SprintError('Include a short note about your availability.')
            payload.update(status='New times requested', chosen=None)
        else:
            payload.update(status='Declined', chosen=None)
    elif action == 'cancel':
        if not host:
            raise SprintError('Only the recruiter can cancel invitations.', 403)
        if status not in ('Invited','Confirmed','New times requested') or (status=='Confirmed' and old['chosen'] <= now):
            raise SprintError('This meeting cannot be cancelled.', 409)
        payload = dict(old, status='Cancelled', cancellation=note(data.get('message','')))
    else:
        raise SprintError('Unknown interview action.')
    other = student_id if host else host_id
    c.execute("""INSERT INTO interviews(submission_id,recruiter_id,builder_id,revision,updated,unread_for,payload)
        VALUES(?,?,?,?,?,?,?) ON CONFLICT(submission_id) DO UPDATE SET revision=excluded.revision,
        updated=excluded.updated, unread_for=excluded.unread_for, payload=excluded.payload""",
        (target,host_id,student_id,revision+1,now,other,json.dumps(payload)))
