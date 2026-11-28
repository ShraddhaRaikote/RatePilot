FROM node:22-bookworm-slim AS frontend
WORKDIR /build
COPY frontend/ratepilot/package*.json ./
RUN npm ci
COPY frontend/ratepilot/ .
RUN npm run build

FROM python:3.12-slim
WORKDIR /srv/ratepilot
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PORT=8080
COPY backend/requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt
COPY backend/app ./app
COPY --from=frontend /build/dist/ratepilot/browser ./web
RUN useradd --create-home ratepilot
USER ratepilot
EXPOSE 8080
CMD ["sh", "-c", "exec uvicorn app.deployment:app --host 0.0.0.0 --port \"${PORT}\""]
