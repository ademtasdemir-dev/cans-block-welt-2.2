# Cans Block-Welt Abenteuer

Version 2.0. 3D-Blockwelt mit Kopfrechnen, komplett offline auf PC, Tablet und Handy.

Alles aus Classic, dazu eine Werkbank mit 121 Angeboten (Waffen, Rüstung, Werkzeug, Möbel, Betten, Essen), harmlose Monster bei Nacht, Herzen, steigende Punkte in Aufgabenkapiteln und ein Admin-Modus.

![Monster bei Nacht](bilder/monster.png)
![Werkbank](bilder/werkbank.png)

## Spielen

- **Android:** [Cans_Block_Welt_2.2.apk](Cans_Block_Welt_2.2.apk) herunterladen und installieren (ab Android 8).
- **PC:** Repo als ZIP laden, entpacken, `spiel/index.html` öffnen.

Umfang: 121 Angebote an der Werkbank, abschaltbare Monster, Admin im Menü bei „Spielstand“.

Andere Version: [cans-block-welt-classic](https://github.com/ademtasdemir-dev/cans-block-welt-classic). Die ruhige erste Version ohne Monster. Beide Apps haben dieselbe Kennung und können nicht gleichzeitig installiert sein.

## Selbst bauen

Nötig: Python 3, Node, Java und das Android SDK (Build-Tools 35.0.0, Plattform 35).

```
mkdir -p nodetool && npm install --prefix nodetool esbuild
export ANDROID_SDK_ROOT=/pfad/zum/sdk
bash apk.sh
```

Der Signaturschlüssel liegt absichtlich nicht im Repo. Ohne ihn wird ein neuer erzeugt. Damit gebaute Apps lassen sich nicht über die vorhandene installieren. Für echte Updates den Ordner `schluessel` mit `cansblockwelt.jks` und `passwort.txt` dazulegen.

## Lizenzen

Technische Basis ist Voxelcraft (BridgeMind, MIT), dazu three.js (MIT) und freie Schriften. Alle Texte stehen in [LIZENZEN.txt](LIZENZEN.txt).

## Spielzeit (ab 2.2)

1,5 Stunden am Tag, fuenf Minuten vorher eine Warnung, danach Schluss bis morgen. Eltern-PIN: Menue > Spielzeit (Eltern), gleich nach der Installation festlegen.
