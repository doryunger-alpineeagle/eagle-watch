#!/bin/bash
# Setup and start services required for running scenarios using Docker Compose
# This starts Redis and gcs_be backend via Docker Compose

set -uo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SANDBOX_DIR="$(dirname "$SCRIPT_DIR")"

REDIS_HOST=${REDIS_HOST:-localhost}
REDIS_PORT=${REDIS_PORT:-6379}
GCS_BE_PORT=${GCS_BE_PORT:-8765}

echo "=========================================="
echo "Setting up services for sandbox"
echo "Using Docker Compose"
echo "=========================================="
echo ""

# Check if Docker Compose is available
if ! command -v docker &> /dev/null; then
    echo "❌ Error: Docker is not installed or not in PATH"
    echo "   Please install Docker: https://docs.docker.com/get-docker/"
    exit 1
fi

if ! docker compose version &> /dev/null && ! docker-compose version &> /dev/null; then
    echo "❌ Error: Docker Compose is not available"
    echo "   Please install Docker Compose"
    exit 1
fi

# Check if Redis is running (either locally or in Docker)
check_redis() {
    if command -v redis-cli &> /dev/null; then
        if redis-cli -h "$REDIS_HOST" -p "$REDIS_PORT" ping &> /dev/null; then
            return 0
        fi
    fi
    # Also check if Docker container is running
    if docker ps --format '{{.Names}}' 2>/dev/null | grep -q redis; then
        return 0
    fi
    return 1
}

# Check if services are running via Docker Compose
check_docker_services() {
    cd "$SANDBOX_DIR"
    if docker compose ps --format '{{.Status}}' 2>/dev/null | grep -q "Up"; then
        return 0
    fi
    return 1
}

# Check if container is running but Redis port might not be exposed or Redis binding needs update
if check_docker_services; then
    cd "$SANDBOX_DIR"
    # Check if Redis port is exposed
    if ! docker compose ps --format '{{.Ports}}' 2>/dev/null | grep -q ":6379->"; then
        echo "Container is running but Redis port is not exposed."
        echo "Restarting container to expose Redis port..."
        docker compose down
        REDIS_BIND_ADDRESS=0.0.0.0 SCENARIO=${SCENARIO:-basic_single_uav} docker compose up -d
        sleep 10
    else
        # Port is exposed, but Redis might be bound to 127.0.0.1
        # Check if we can connect (if not, Redis needs to be restarted with new binding)
        if command -v redis-cli &> /dev/null; then
            if ! redis-cli -h "$REDIS_HOST" -p "$REDIS_PORT" ping &> /dev/null; then
                echo "Redis port is exposed but not accepting connections."
                echo "Restarting container to apply Redis binding changes..."
                docker compose restart sandbox
                sleep 10
            fi
        fi
    fi
fi

# Start services with Docker Compose if not running
if ! check_redis && ! check_docker_services; then
    echo "Starting services with Docker Compose..."
    cd "$SANDBOX_DIR"
    
    # Check if docker-compose.yml exists
    if [ ! -f "docker-compose.yml" ]; then
        echo "❌ Error: docker-compose.yml not found in $SANDBOX_DIR"
        exit 1
    fi
    
    # Start the sandbox container (contains Redis, gcs_be, and sandbox_manager via supervisord)
    echo "Starting sandbox container..."
    # Set REDIS_BIND_ADDRESS to 0.0.0.0 for local development (allows external access)
    REDIS_BIND_ADDRESS=0.0.0.0 SCENARIO=${SCENARIO:-basic_single_uav} docker compose up -d
    
    if [ $? -ne 0 ]; then
        echo "❌ Error: Failed to start Docker Compose services"
        echo "   Check if Docker is running: docker ps"
        exit 1
    fi
    
    
    echo "Waiting for services to start..."
    # Wait for container to be fully ready
    CONTAINER_NAME=$(docker compose ps --format '{{.Name}}' 2>/dev/null | head -1)
    if [ -n "$CONTAINER_NAME" ]; then
        echo "Waiting for container to be ready..."
        for i in {1..30}; do
            if docker exec "$CONTAINER_NAME" test -S /var/run/supervisor.sock 2>/dev/null; then
                echo "Container is ready"
                break
            fi
            if [ $i -eq 30 ]; then
                echo "⚠ Warning: Container may not be fully ready, but continuing..."
            fi
            sleep 1
        done
        
        echo "Stopping sandbox_manager service in Docker (we'll run it locally)..."
        docker exec "$CONTAINER_NAME" supervisorctl stop sandbox_manager 2>/dev/null || {
            echo "⚠ Warning: Could not stop sandbox_manager in Docker (may already be stopped or not started yet)"
        }
    fi
    
    # Verify Redis is accessible
    echo "Verifying Redis connection..."
    for i in {1..30}; do
        if command -v redis-cli &> /dev/null; then
            if redis-cli -h "$REDIS_HOST" -p "$REDIS_PORT" ping &> /dev/null; then
                echo "✓ Redis is accessible"
                break
            fi
        else
            # If redis-cli not available, check if container is running
            if docker ps --format '{{.Names}}' 2>/dev/null | grep -q sandbox; then
                echo "✓ Docker container is running (assuming Redis is available)"
                break
            fi
        fi
        if [ $i -eq 30 ]; then
            echo "❌ Error: Redis is not accessible after 30 seconds"
            echo "   Check Docker Compose logs: docker compose logs"
            exit 1
        fi
        sleep 1
    done
else
    echo "✓ Services appear to be running"
    # If Docker is running, ensure Redis is accessible and stop sandbox_manager
    CONTAINER_NAME=$(cd "$SANDBOX_DIR" && docker compose ps --format '{{.Name}}' 2>/dev/null | head -1)
    if [ -n "$CONTAINER_NAME" ]; then
        # Wait for supervisor to be ready
        for i in {1..10}; do
            if docker exec "$CONTAINER_NAME" test -S /var/run/supervisor.sock 2>/dev/null; then
                docker exec "$CONTAINER_NAME" supervisorctl stop sandbox_manager 2>/dev/null || true
                break
            fi
            sleep 1
        done
    fi
fi

echo ""
echo "=========================================="
echo "Services are ready!"
echo "=========================================="
echo ""
echo "Redis: $REDIS_HOST:$REDIS_PORT"
echo "gcs_be: http://localhost:$GCS_BE_PORT"
echo ""
echo "Note: Services are running in Docker Compose"
echo "To view logs: docker compose logs -f"
echo "To stop: docker compose down"
echo ""
