# 🧭 Situations-Kompass (PWA)

Dein persönlicher, datenschutzfreundlicher **Situations-Kompass** für Ideen, Orientierung und Alltag – gebaut als leichtgewichtige **Progressive Web App (PWA)** mit reinem HTML, CSS und Vanilla JavaScript (ohne Frameworks, ohne Backend, 100 % offline-fähig).

---

## ✨ Funktionen

1. **Schnell-Erfassung (Tab 1 – unter 10 Sekunden)**
   - Große, daumenfreundliche Kategorien: 💡 Idee, ⚡ Problem / Ärger, 🔋 Energie-Moment, 🧠 Gedanke
   - Schnelles Textfeld (optimiert für Smartphone-Tastatur & Spracheingabe)
   - Sofortige Speicherung mit Datum, Uhrzeit, Kategorie und Status `unbewertet` im `LocalStorage`
2. **Abend-Review (Tab 2 – Bewerten)**
   - Übersicht aller noch unbewerteten Einträge inkl. Zähler-Badge
   - Relevanz-Bewertung von **1 bis 5 Sternen** und optionaler **Nächster Mini-Schritt**
   - Status wechselt nach dem Speichern automatisch auf `bewertet`
3. **Verlauf & KI-Export (Tab 3 – Gemini & NotebookLM)**
   - Filterbar (Alle / Bewertet / Unbewertet) & sortierbar (Datum / Bewertung)
   - **Für Gemini kopieren**: Kopiert alle Einträge als sauberes Markdown inklusive Analyse-Prompt direkt in die Zwischenablage
   - **Als `.md`-Datei speichern**: Lädt `kompass-export.md` für Google NotebookLM herunter
   - **JSON Backup (Export / Import)**: Sicherung und Wiederherstellung für einen Gerätewechsel

---

## 💻 1. App lokal testen

Da Progressive Web Apps (Service Worker & Manifest) einen lokalen Webserver statt `file://` benötigen, starte im Projektordner einfach einen kurzen lokalen Server:

### Option A: Mit Python (häufig bereits installiert)
```powershell
python -m http.server 8080
```
Öffne danach im Browser: `http://localhost:8080`

### Option B: Mit Node.js
```powershell
npx serve .
```

### Option C: In VS Code
Mit der Erweiterung **Live Server** per Rechtsklick auf `index.html` → **Open with Live Server**.

> **Tipp für Mobil-Ansicht am PC:** Drücke im Browser `F12` und aktiviere die Geräte-Symbolleiste (`Strg + Shift + M`), um das Layout wie auf deinem Google Pixel zu testen.

---

## 📱 2. Kostenlos über GitHub Pages aufs Google Pixel bringen

GitHub Pages hostet die App kostenlos über **HTTPS** – die Voraussetzung, damit Android Chrome sie als echte App installieren kann.

### Schritt 1: Repository auf GitHub anlegen & Dateien hochladen
1. Erstelle auf [github.com](https://github.com) ein neues Repository (z. B. `situations-kompass`).
2. Lade alle Dateien dieses Ordners hoch (per Web-Upload oder über Git):
   ```powershell
   git init
   git add .
   git commit -m "Erste Version Situations-Kompass PWA"
   git branch -M main
   git remote add origin https://github.com/<DEIN-BENUTZERNAME>/situations-kompass.git
   git push -u origin main
   ```

### Schritt 2: GitHub Pages aktivieren
1. Öffne dein Repository auf GitHub und gehe zu **Settings → Pages**.
2. Wähle unter **Build and deployment → Source**: `Deploy from a branch`.
3. Wähle den Branch `main` und den Ordner `/ (root)` → Klicke auf **Save**.
4. Nach ca. 1–2 Minuten ist deine App erreichbar unter:
   `https://<DEIN-BENUTZERNAME>.github.io/situations-kompass/`

### Schritt 3: Auf dem Google Pixel als App installieren
1. Öffne die GitHub-Pages-URL auf deinem Google Pixel in **Google Chrome**.
2. Tippe entweder oben rechts in der App auf **„App installieren“** oder im Chrome-Menü (`⋮`) auf **„Zum Startbildschirm hinzufügen“ → „Installieren“**.
3. Das Kompass-Icon erscheint auf deinem Startbildschirm – die App startet im Vollbild ohne Browserleiste und funktioniert danach auch **komplett offline**.

---

## 🔒 Datenschutz & Backup

- Alle Einträge werden ausschließlich lokal im Browser deines Geräts (`localStorage`) gespeichert – es werden keinerlei Daten an einen Server gesendet.
- Nutze vor einem Handywechsel oder Browser-Reset in **Tab 3 → Backup** den Button **„JSON exportieren“**, um eine Sicherungsdatei herunterzuladen, und lade sie auf dem neuen Gerät über **„JSON importieren“** wieder ein.
