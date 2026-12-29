Credence

Your work speaks louder than your résumé.

Credence is a proof-of-work recruitment and professional networking platform designed to connect talented builders with recruiters through demonstrated skills, real-world challenges and evidence-based evaluation.

Instead of relying solely on traditional résumés, Credence enables individuals to showcase their technical abilities, build professional credibility and discover career opportunities through projects they have actually completed.

## The Problem

Traditional recruitment often relies heavily on qualifications, résumé keywords and conventional interviews. These methods do not always reflect a candidate's practical abilities, technical understanding or capacity to solve real-world problems.

Credence introduces an alternative approach: evaluate talent through execution, technical evidence and demonstrated capabilities.

## Core Features

### Builder Platform

- Professional profiles and project portfolios
- Real-world challenge discovery and participation
- Project submission and evidence collection
- Technical architectural defence
- Proof Passport and professional reputation
- Career opportunities and interview scheduling
- Professional networking and real-time messaging

### Recruiter Platform

- Challenge creation with configurable requirements and deadlines
- Candidate discovery and comparison
- Project submission inspection
- Rubric-based evaluation and scoring
- Candidate shortlisting and hiring pipelines
- Interview scheduling
- Recruitment feedback and analytics

### Project Evaluation Engine

Credence combines automated testing with human evaluation.

Supported local automated assessment capabilities include:

- Program input/output testing
- Interactive website testing
- JSON API testing
- Mobile and desktop viewport checks
- GitHub repository evidence analysis
- Technical defence sessions
- SHA-256 artifact fingerprinting

### Scoring Architecture

For runnable assessment challenges:

| Evaluation component | Maximum score |
|---|---:|
| Automated assessment | 600 |
| Recruiter evaluation | 400 |
| Total | 1,000 |

Evidence-only challenges support a separate manual recruiter evaluation out of 400 in V34.

Automated results represent completed test cases, not a guarantee of project quality or authorship. Challenge scores remain separate from permanent professional reputation.

## Professional Networking

Credence includes an integrated networking experience where builders and recruiters can:

- Publish professional updates and projects
- Connect with other members
- Exchange messages
- Interact through comments and reactions
- Discover companies and professional opportunities

## Technology Stack

| Layer | Technology |
|---|---|
| Frontend | JavaScript, HTML5, CSS3 |
| Backend | Python |
| Database | PostgreSQL, Supabase |
| Local development | SQLite |
| Assessment engine | Docker-based local testing |
| Security | Role-based authorization, password hashing and secure sessions |
| Deployment | Render, Docker |
| Version control | Git and GitHub |

## System Architecture

```text
Builder / Recruiter
        |
   Web Interface
        |
    Python API
        |
  Business Logic
     /      \
PostgreSQL   Assessment Engine
             (Trusted local testing)
```

## Project Structure

```text
credence/
├── frontend/
├── backend/
├── runner/
├── examples/
├── tests/
├── Dockerfile
├── render.yaml
└── requirements.txt
```

## Getting Started

### Prerequisites

- Python 3.12 or 3.13
- Git
- Supabase account for cloud database usage
- Docker Desktop for trusted local runnable assessments

### Installation

```bash
git clone https://github.com/Mithun327/credence.git
cd credence
pip install -r requirements.txt
```

Configure the environment using `.env.example`.

Start the application:

```bash
python backend/server.py
```

Open `http://localhost:8000` or the configured port.

For a fresh Windows local test environment, run `START-LOCAL.cmd`.

## Security and Deployment

Credence implements role-based authorization, secure session management, password hashing, server-side validation and scoped access to submissions and candidate information.

Executable project assessments are restricted to trusted local testing. Public deployment disables arbitrary code execution until stronger isolation infrastructure is available.

Never commit database credentials, environment secrets or private application data to version control.

## Project Status

Credence is currently an actively developed full-stack platform and launch candidate.

Future development includes:

- Dedicated isolated assessment infrastructure
- Expanded programming language and framework support
- Advanced verification of full-stack applications
- Improved recruitment intelligence
- Scalability and production security improvements

## Developer

**Mithun Manikandan**

Computer Science and Engineering student

GitHub: [Mithun327](https://github.com/Mithun327)

---

**Credence — Reimagining professional credibility through proof of work.**
