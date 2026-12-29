FROM python:3.12-slim-bookworm
RUN apt-get update && apt-get install -y --no-install-recommends g++ gcc libc6-dev nodejs default-jdk-headless golang-go ruby php-cli && rm -rf /var/lib/apt/lists/*
ENV PLAYWRIGHT_BROWSERS_PATH=/opt/browsers HOME=/tmp GOCACHE=/tmp/go-cache GOPATH=/tmp/gopath GO111MODULE=off GOMAXPROCS=2
RUN pip install --no-cache-dir "playwright>=1.56,<2" && python -m playwright install --with-deps chromium && chmod -R a+rX /opt/browsers
COPY guest.py /opt/guest.py
WORKDIR /tmp
USER 10001:10001
ENTRYPOINT ["python","-I","/opt/guest.py"]
