FROM python:3.10-slim@sha256:403e0b71ca1e8701c2b17b3cddfe0f343950d6e1373faa1cf8520971fd5af03a

WORKDIR /app
RUN apt-get update && apt-get install -y \
    git \
    && rm -rf /var/lib/apt/lists/*

COPY gcs_be/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY whl/gcs_shared_utils-*.whl /tmp/
RUN pip install --no-cache-dir /tmp/gcs_shared_utils-*.whl

COPY gcs_be/ .

ENV PYTHONPATH=/app

EXPOSE 8765

CMD ["python", "gcs_be/main.py"]