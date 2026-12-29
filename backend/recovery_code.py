"""Interactive database operator tool. Never served over HTTP."""
import sys
from security import email_address
from storage import db, MODE

def main():
    if not sys.stdin.isatty() or not sys.stdout.isatty():
        raise SystemExit("Run this command directly in your private terminal.")
    print("Credence V30.1 | Private recovery | " + MODE)
    print("Only issue a code for your own account or after verifying its owner.")
    email = email_address(input("Account email: "))
    with db() as c:
        row = c.execute("SELECT id FROM users WHERE email=?", (email,)).fetchone()
        if not row:
            raise SystemExit("Account not found. Check the email and project .env.")
        from security import create_code
        code = create_code(c, row['id'], 'reset')
        c.commit()
    print("Single-use code, valid for 20 minutes:")
    print(code)
    print("Sign in > Forgot password? > I have a code. Keep the code private.")

if __name__ == '__main__':
    try:
        main()
    except (KeyboardInterrupt, EOFError):
        sys.exit("Cancelled.")
    except ValueError:
        sys.exit("Enter a valid account email.")
    except Exception:
        sys.exit("Recovery failed. Check your .env and start the V30.1 server first.")
