FROM python:3.11-slim

RUN apt-get update && apt-get install -y \
    curl \
    ca-certificates \
    gnupg \
    && install -m 0755 -d /etc/apt/keyrings \
    && curl -fsSL https://download.docker.com/linux/debian/gpg | gpg --dearmor -o /etc/apt/keyrings/docker.gpg \
    && chmod a+r /etc/apt/keyrings/docker.gpg \
    && echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/debian $(. /etc/os-release && echo "$VERSION_CODENAME") stable" > /etc/apt/sources.list.d/docker.list \
    && apt-get update \
    && apt-get install -y docker-ce-cli docker-compose-plugin \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY sandbox/version_manager/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY sandbox/version_manager/ .

RUN mkdir -p /app/sandbox/scripts
COPY sandbox/scripts/generate_sandbox_compose.py /app/sandbox/scripts/generate_sandbox_compose.py

RUN mkdir -p /app/static/img
COPY gcs_fe/public/icons/eaglewatch-logo.png /app/static/img/eaglewatch-logo.png
COPY gcs_fe/public/img/AE_Logo_White_Logo_Only.png /app/static/img/alpine-eagle-logo.png

ENV PYTHONPATH=/app
ENV VERSION_MANAGER_PORT=3003

EXPOSE 3003

CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "3003", "--log-level", "info"]
