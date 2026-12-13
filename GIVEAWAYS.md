# Giveaways

- Faqja publike: /giveaways (aktive + të mëparshme), çdo giveaway: /giveaways/{slug}
- Paneli: Paneli → Giveaways (vetëm owner)
- Databaza: migrimi v13 krijohet vetë në nisje (vetëm tabela të reja, asgjë ekzistuese nuk ndryshon)

## Si funksionon shorti
1. Kliko "🎲 PICK RANDOM WINNER" dhe konfirmo.
2. Serveri, në një transaksion: mbyll regjistrimet, ngrin listën e pjesëmarrësve aktivë, zgjedh një biletë me
   `crypto.randomInt` (gjenerator kriptografik, shans i barabartë) dhe e RUAN fituesin para animacionit.
3. Hapet ekrani i plotë për live. Rifreskimi / "Replay" tregon gjithmonë të njëjtin fitues.
4. Databaza nuk lejon ndryshimin ose fshirjen e shortit, as dy fitues njëkohësisht.
5. Short i ri vetëm kur fituesi skualifikohet ose nuk e merr çmimin pas afatit; arsyeja dhe historia ruhen.

## Mbrojtja nga abuzimi
- 1 pjesëmarrje për email dhe 1 për Telegram (pa dallim shkronjash; Gmail me pika/+ = i njëjti email), UNIQUE në databazë
- CAPTCHA proof-of-work e nënshkruar nga serveri (një përdorim) + kurth për bot-ë
- Kufi kërkesash për rrjet; disa persona në të njëjtin rrjet NUK bllokohen, vetëm shënohen
- Sinjale dyshimi (email i përkohshëm, formular shumë i shpejtë, shfletues automatik, i njëjti rrjet) → filtri "Të dyshimtë"
- Konfirmimi i email-it (opsional për çdo giveaway)

## Opsionale: Cloudflare Turnstile
Shto në Vercel `TURNSTILE_SITE_KEY` dhe `TURNSTILE_SECRET_KEY` (nga dash.cloudflare.com → Turnstile) dhe Redeploy.
Pa to, punon CAPTCHA e brendshme.

Rregullat dhe njoftimi i privatësisë janë shabllone të ndryshueshme; kontrolloji sipas ligjit të vendit ku zhvillohet giveaway.
