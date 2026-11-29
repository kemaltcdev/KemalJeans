# Postavljanje servera (Ubuntu 24.04 LTS)

Korake izvršava ko postavlja server, redom. Ništa od ovoga nije pokrenuto na pravom serveru;
komande su standardne za Ubuntu 24.04, ali se mogu razlikovati kod hostinga. **Prije zatvaranja
prijave lozinkom obavezno provjerite prijavu ključem u drugom prozoru**, inače se možete zaključati vani.

## 1. Korisnik i SSH ključ

```sh
# na SVOM računaru (ako još nemate ključ)
ssh-keygen -t ed25519 -C "kemaljeans-server"
ssh-copy-id root@IP_SERVERA

# na serveru
adduser kemal
usermod -aG sudo kemal
rsync --archive --chown=kemal:kemal ~/.ssh /home/kemal
```

U NOVOM prozoru provjerite: `ssh kemal@IP_SERVERA` (mora ući bez lozinke servera).

## 2. Zaključavanje SSH-a

`/etc/ssh/sshd_config.d/99-kemaljeans.conf`:

```
PermitRootLogin no
PasswordAuthentication no
KbdInteractiveAuthentication no
PubkeyAuthentication yes
AllowUsers kemal
MaxAuthTries 3
LoginGraceTime 20
X11Forwarding no
```

```sh
sudo sshd -t && sudo systemctl reload ssh
```

Ponovo provjerite prijavu u novom prozoru, prije nego zatvorite postojeći.

## 3. Firewall: samo SSH i web

```sh
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw allow 443/udp   # HTTP/3
sudo ufw enable
sudo ufw status verbose
```

Napomena: Docker objavljuje portove mimo ufw-a. Zato compose.yaml veže bazu i shop samo na
`127.0.0.1`. Ne mijenjajte to.

## 4. Automatske sigurnosne zakrpe

```sh
sudo apt update && sudo apt install -y unattended-upgrades
sudo dpkg-reconfigure -plow unattended-upgrades
```

## 5. Zaštita od pogađanja SSH-a i skenera

Jedno od dva (CrowdSec dijeli liste napadača sa zajednicom):

```sh
# CrowdSec
curl -s https://install.crowdsec.net | sudo sh
sudo apt install -y crowdsec crowdsec-firewall-bouncer-iptables
sudo cscli collections install crowdsecurity/sshd crowdsecurity/caddy

# ili fail2ban
sudo apt install -y fail2ban
```

## 6. Docker i Caddy

- Docker Engine: https://docs.docker.com/engine/install/ubuntu/
- Caddy: https://caddyserver.com/docs/install#debian-ubuntu-raspbian, a zatim `deploy/Caddyfile` u `/etc/caddy/Caddyfile`, `SITE_DOMAIN` i `ACME_EMAIL` u `/etc/default/caddy`, `sudo caddy validate --config /etc/caddy/Caddyfile`, `sudo systemctl reload caddy`.

## 7. Shop

Prema README → „Produkcija“. U `.env.production` obavezno postavite `POSTGRES_PASSWORD`, `APP_DB_PASSWORD`,
`ADMIN_LOGIN_PATH`, `NEXT_PUBLIC_SITE_URL` (https), `RESEND_API_KEY`, `RESEND_FROM` i `BACKUP_AGE_RECIPIENT`.
Datoteka mora biti dostupna samo vlasniku: `chmod 600 .env.production`.

## 8. Poslije pokretanja

- https://www.ssllabs.com/ssltest/ (očekivano A ili A+) i https://developer.mozilla.org/en-US/observatory
- UptimeRobot (ili sličan servis) na `https://DOMENA/api/health`, s upozorenjem na e-mail
- Domena: zaključavanje kod registrara (transfer lock), 2FA na računu registrara i DNS-a, CAA zapis `0 issue "letsencrypt.org"`, a DNSSEC ako ga registrar nudi
- E-mail (Resend): SPF, DKIM i DMARC zapisi koje Resend pokaže za domenu; DMARC prvo `p=none` sa izvještajima, poslije `p=quarantine`
- Cloudflare (po želji): proxy ispred servera, „Full (strict)“ SSL, WAF s osnovnim pravilima; firewall servera tada pušta 80/443 samo s Cloudflare adresa, a u `deploy/Caddyfile` treba uključiti CF-Connecting-IP (komentar u fajlu)
