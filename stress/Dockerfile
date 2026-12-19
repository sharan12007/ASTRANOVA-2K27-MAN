# k6 runner for Railway (TEST project only). Runs the scripts in SCRIPTS, then serves the HTML reports.
FROM grafana/k6:0.55.0 AS k6
FROM alpine:3.20
RUN apk add --no-cache busybox-extras ca-certificates
COPY --from=k6 /usr/bin/k6 /usr/bin/k6
WORKDIR /stress
COPY . .
RUN chmod +x run.sh
CMD ["/stress/run.sh"]
