# syntax=docker/dockerfile:1
# Build context: repository root (docker build -f backend/Dockerfile .)
# Ubuntu 24.04 LTS: ships Tesseract with Kazakh language data; Python 3.12.
FROM ubuntu:24.04

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1 PIP_DISABLE_PIP_VERSION_CHECK=1 \
    DEBIAN_FRONTEND=noninteractive VIRTUAL_ENV=/opt/venv PATH=/opt/venv/bin:$PATH

# OCR for screenshots: Kazakh, Russian and English language data.
# Optional build secret "build_ca": a CA bundle for builds behind a TLS-intercepting
# proxy (docker build --secret id=build_ca,src=ca.pem). It is not stored in the image.
RUN --mount=type=secret,id=build_ca,required=false \
    if [ -f /run/secrets/build_ca ]; then echo 'Acquire::https::CAInfo "/run/secrets/build_ca";' > /etc/apt/apt.conf.d/99build-ca; fi \
 && apt-get update \
 && apt-get install -y --no-install-recommends python3 python3-venv ca-certificates \
      tesseract-ocr tesseract-ocr-kaz tesseract-ocr-rus tesseract-ocr-eng \
 && rm -f /etc/apt/apt.conf.d/99build-ca && rm -rf /var/lib/apt/lists/* \
 && python3 -m venv /opt/venv

WORKDIR /srv/backend
COPY backend/requirements.lock .
RUN --mount=type=secret,id=build_ca,required=false \
    if [ -f /run/secrets/build_ca ]; then export PIP_CERT=/run/secrets/build_ca; fi; pip install -r requirements.lock

COPY backend/app ./app
# Offline benchmark shown in the admin model-monitoring view (read-only).
COPY ml/reports /srv/ml/reports

RUN useradd --system --uid 10001 --home-dir /nonexistent --shell /usr/sbin/nologin qorgan
USER qorgan

EXPOSE 8000
HEALTHCHECK --interval=15s --timeout=3s --retries=5 \
  CMD python -c "import urllib.request,sys; sys.exit(0 if urllib.request.urlopen('http://127.0.0.1:8000/api/v1/health', timeout=2).status == 200 else 1)"

# Forwarded headers are trusted only from FORWARDED_ALLOW_IPS (the edge proxy).
CMD ["sh", "-c", "exec uvicorn app.main:app --host 0.0.0.0 --port 8000 --proxy-headers --forwarded-allow-ips=\"${FORWARDED_ALLOW_IPS:-127.0.0.1}\" --no-server-header"]
