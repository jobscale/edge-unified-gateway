fly apps create edge-app-gateway
fly deploy
fly scale show
fly scale count 1
fly machines list
fly machines destroy e784102dbe3508 --force
fly machines restart 32870134c02258 --force
fly ssh console -C "sh -s" < checkFd.sh
fly apps list
fly status
fly certs add edge.jsx.jp
fly certs list
fly certs show edge.jsx.jp
fly certs check edge.jsx.jp
fly ips allocate-v4 -a edge-app-gateway
