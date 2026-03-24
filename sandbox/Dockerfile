
FROM ubuntu:22.04

ENV DEBIAN_FRONTEND=noninteractive

RUN apt-get update && apt-get install -y \
    python3.11 \
    python3.11-venv \
    python3-pip \
    curl \
    redis-server \
    supervisor \
    && rm -rf /var/lib/apt/lists/*

RUN curl -fsSL https://deb.nodesource.com/setup_18.x | bash - \
    && apt-get install -y nodejs \
    && rm -rf /var/lib/apt/lists/*

RUN update-alternatives --install /usr/bin/python python /usr/bin/python3.11 1 \
    && update-alternatives --install /usr/bin/python3 python3 /usr/bin/python3.11 1

WORKDIR /app


COPY gcs_be/requirements.txt /tmp/gcs_be_requirements.txt
RUN pip3 install --no-cache-dir -r /tmp/gcs_be_requirements.txt

RUN pip3 install --no-cache-dir pyyaml>=6.0 async_timeout flask

COPY whl/gcs_shared_utils-*.whl /tmp/
RUN pip3 install --no-cache-dir /tmp/gcs_shared_utils-*.whl && rm -f /tmp/gcs_shared_utils-*.whl


COPY gcs_be/gcs_be/ /app/gcs_be/

COPY sandbox/sandbox_manager/ /app/sandbox_manager/

COPY sandbox/gui_web/ /app/gui_web/

COPY sandbox/commands/ /app/commands/

COPY sandbox/config/ /app/config/

COPY gcs_fe/ /app/frontend/

COPY sandbox/overlay/ /app/frontend/

RUN cd /app/frontend && npm install

COPY sandbox/tile-server/ /app/tile-server/
RUN cd /app/tile-server && npm install --omit=dev

RUN mkdir -p /app/mbtiles /app/scenarios /var/log/supervisor /var/run/redis

COPY sandbox/mbtiles/*.mbtiles /app/mbtiles/


COPY sandbox/supervisord.conf /etc/supervisor/conf.d/supervisord.conf


ENV PYTHONPATH=/app
ENV REDIS_HOST=localhost
ENV REDIS_PORT=6379
ENV REDIS_BIND_ADDRESS=127.0.0.1
ENV MBTILES_DIR=/app/mbtiles
ENV SCENARIOS_DIR=/app/scenarios
ENV FE_PORT=3001
ENV TILE_SERVER_PORT=3001
ENV GCS_BE_HOST=localhost
ENV GCS_BE_PORT=8765

EXPOSE 3001 3002 8765


CMD ["/usr/bin/supervisord", "-c", "/etc/supervisor/conf.d/supervisord.conf"]
