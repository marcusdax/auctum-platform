Real Kaffelogic Studio `.kpro` files, used only as test fixtures for `src/lib/kproExport.ts`.

They are Kaffelogic Ltd's own core roast profiles (the "12 core profiles"), publicly distributed by Kaffelogic at
https://community.kaffelogic.com/viewtopic.php?t=201 and mirrored in public GitHub repositories (for example
smicbee/CoffeeRoast). They are kept byte-for-byte as downloaded and are Kaffelogic Ltd's work. The test parses each file, checks
the structure the exporter relies on, and checks that the exporter's key list and curve encoding match them.
