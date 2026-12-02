# Astroinformatyka — nowy projekt

## Synteza i piano

Pod surowym tonem znajduje się synteza Web Audio: unison 1–7 głosów,
detune, panorama stereo, filtr dolnoprzepustowy i ADSR. Sustain oznacza
poziom utrzymywany podczas trzymania klawisza, release rozpoczyna się po
jego puszczeniu. Nowe ustawienia dotyczą nowo zagranych nut.

Piano: `Q 2 W 3 E R 5 T 6 Y 7 U I 9 O 0 P` gra kolejne półtony od C do E
kolejnej oktawy. Litery to białe klawisze, cyfry to czarne. Numpad 1–0
pozostaje dodatkowym zestawem białych klawiszy. Można grać
kilka nut naraz (do 8). Skróty nie działają przy edycji inputów/selectów.
Utrata fokusu okna lub zmiana gwiazdy zatrzymuje trzymane nuty.

Odsłuch po ustawieniach renderuje się automatycznie jako stereo WAV,
z wykresem sygnału i eksportem. Próbka gra nutę C wybranej oktawy przez
ustawiony czas, następnie pełne release. Piano używa tego samego grafu DSP.

**Podział obliczeń:** Python przygotowuje wavetable i generuje pierwotny,
surowy WAV przez API. Nowa synteza i piano działają lokalnie w przeglądarce
w `frontend/src/audio/synth.ts`: współczynniki Fouriera z próbek -> Web Audio
PeriodicWave -> rozstrojone oscylatory -> panorama -> ADSR -> lowpass ->
głośność i kompresor ochronny. Web Audio ogranicza harmoniczne dla wysokości.
Próbkę przygotowuje OfflineAudioContext, granie live AudioContext.
Nie pobieramy wszystkich wysokości z API i nie korzystamy z próbek instrumentów.

## Picker i odsłuch

Frontend pokazuje wybór gwiazdy, jej wykres i odtwarzacz. Endpoint
`GET /api/wavetables/{star_id}/audio` generuje 3-sekundowy WAV mono 44,1 kHz
na C4 (261,63 Hz). **Dźwięk przetwarza Python w `server/audio.py`**:
ograniczenie harmonicznych poniżej Nyquista, cykliczny odczyt wavetable
z interpolacją liniową, łagodny początek/koniec i wyrównanie RMS z limitem
szczytów. `server/main.py` wysyła PCM16 WAV do przeglądarki. React tylko
wybiera źródło, rysuje dane i odtwarza WAV przez natywne `<audio>`.
Zmiana wyboru zatrzymuje poprzedni odtwarzacz; odtwarzanie wymaga kliknięcia.
Surowe dane na wavetable nadal przetwarza osobny skrypt w `scripts/`.
Powyższy opis dotyczy surowego tonu; unison i ADSR są w opisanej wyżej sekcji syntezy. Konwolucji jeszcze nie ma.

Minimalny punkt wyjścia: przygotowanie danych w Pythonie, lokalne API,
wykresy w React + TypeScript + Vite + Tailwind CSS 4. Bez dashboardowego
layoutu ani przenoszenia Streamlita; z prostym odsłuchem wybranej fali.

## Uruchomienie

Z katalogu projektu (Python 3.11+, Node 22.12+):

```powershell
python -m venv .venv
.\.venv\Scripts\python -m pip install -r requirements.txt
.\.venv\Scripts\python scripts/prepare_wavetables.py --download
.\.venv\Scripts\python -m uvicorn server.main:app --host 127.0.0.1 --port 8000 --reload
```

W drugim terminalu:

```powershell
cd frontend
npm install
npm run dev
```

Frontend: http://localhost:5173. API i dokumentacja: http://127.0.0.1:8000/docs.
Vite przekazuje `/api` do backendu — frontend nie potrzebuje konfiguracji CORS.
Build frontendu: `npm run build`.

## Podział

- `scripts/prepare_wavetables.py`: pobieranie brakujących obserwacji (`--download`),
  czyszczenie, phase folding, przeliczenie na strumień i przygotowanie wavetable.
- `server/main.py`: API danych i endpoint generujący WAV przez `server/audio.py`.
- `frontend/src/api.ts`: typy danych i komunikacja z API.
- `frontend/src/components/WavetablePlot.tsx`: sam wykres SVG jednego cyklu.
- `frontend/src/App.tsx`: pobranie i wyświetlenie wykresów, obsługa ładowania i błędów.
- `data/raw`: pięć oryginalnych plików fotometrycznych.
- `data/sources.json`: jawna lista obiektów, okresów i epok z katalogu.
- `data/processed`: odtwarzalne JSON-y zawierające próbki, fazy, jakość i pochodzenie.

`data/raw/` i `data/processed/` są w `.gitignore`; w repo zostaje manifest
`data/sources.json`. Po świeżym klonowaniu użyj `--download` jak wyżej.
Skrypt pobiera brakujące pliki i buduje JSON-y. Kolejne uruchomienia mogą
działać offline na pobranych danych. Opcjonalne `--data-dir KATALOG` pozwala
odtworzyć dane w innym, pustym miejscu bez naruszania bieżącej biblioteki.
Przetwarza pięć wcześniej
wybranych, kontrastowych cefeid fundamentalnych LMC. Nie wykonuje ponownie
przeszukiwania całego katalogu. Dobór różnorodnych gwiazd jest wynikiem
poprzedniego eksperymentu; zaawansowana synteza i IR nie są jeszcze częścią nowej aplikacji.
Ścieżki Pythona liczone są względem plików, nie bieżącego katalogu roboczego.

Pipeline: MAD → faza → względny strumień i jego niepewność → 128 ważonych
binów → interpolacja okresowa → Savitzky–Golay → odjęcie średniej → normalizacja.
JSON zapisuje SHA-256 obserwacji oraz adresy danych i katalogu. Parametry są
ustalone, aby ponowne uruchomienie dawało ten sam wynik.

Źródło: https://www.astrouw.edu.pl/ogle/ogle4/OCVS/lmc/cep/.
OGLE-IV: Udalski, Szymański & Szymański (2015), Acta Astron. 65, 1.
Cefeidy LMC: Soszyński et al. (2015), Acta Astron. 65, 297.
