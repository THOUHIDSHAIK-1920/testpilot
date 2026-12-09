FROM python:3.12-slim

WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

ENV AI_HOST=0.0.0.0
ENV AI_PORT=8100
EXPOSE 8100

CMD ["python", "main.py"]
