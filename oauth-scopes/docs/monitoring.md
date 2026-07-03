# Monitoring & Alerting (§9)

## Log pipeline (Pino → Loki → Grafana)

```
auth-server / resource-api
  │  Pino JSON to stdout
  │  (Authorization header + token fields redacted automatically)
  ▼
Promtail (or alloy)  ──► Loki ──► Grafana Alerting
```

Example `promtail` job:

```yaml
scrape_configs:
  - job_name: oauth-demo
    static_configs:
      - targets: [localhost]
        labels:
          app: oauth-demo
          __path__: /var/log/oauth-demo/*.log
    pipeline_stages:
      - json:
          expressions:
            level: level
            reqId: reqId
            ip: remoteAddress
```

Grafana alert: `count_over_time({app="oauth-demo"} |= "anomaly: 401 burst" [5m]) > 0`

---

## fail2ban (IDS for Caddy logs)

`/etc/fail2ban/filter.d/caddy-401.conf`:
```ini
[Definition]
failregex = ^<HOST> .* "(?:GET|POST) /[^"]*" 401
ignoreregex =
```

`/etc/fail2ban/jail.d/caddy-401.conf`:
```ini
[caddy-401]
enabled  = true
port     = http,https
filter   = caddy-401
logpath  = /var/log/caddy/access.log
maxretry = 10
findtime = 60
bantime  = 600
```

---

## Key metrics to watch

| Metric | Alert threshold | Indicates |
|---|---|---|
| 401 rate on `/token` | > 5/min from single IP | Credential stuffing |
| Refresh token reuse events | Any | Stolen refresh token in use |
| 429 rate on any endpoint | Sustained | DoS / scraper |
| `level=error` log lines | Spike | Server-side exception |
