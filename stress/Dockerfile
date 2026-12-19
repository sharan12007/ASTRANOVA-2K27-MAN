# k6 runner for Railway (TEST project only). Runs the scripts in SCRIPTS, serves reports + live dashboard (web.py).
FROM grafana/k6:0.55.0 AS k6
FROM alpine:3.20
RUN apk add --no-cache python3 ca-certificates
COPY --from=k6 /usr/bin/k6 /usr/bin/k6
WORKDIR /stress
COPY . .
RUN chmod +x run.sh
CMD ["/stress/run.sh"]
