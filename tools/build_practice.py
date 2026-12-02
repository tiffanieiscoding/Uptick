"""Builds data/practice.json: practice themes and wrong options for 'name' questions.

Every question in data/questions.json must belong to exactly one theme. Run:
    python3 tools/build_practice.py
"""
import json
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent

THEMES = [
    ("basics", "Investing basics", "$", "#4ade80",
     "q4 m004 m007 m015 m016 m017 m018 m019 m020 m021 m022 m023 m026 m032 m042 m043 m048 m057 "
     "m058 m071 m090 d047 n002 n006 n007 n008 n013 n018 n021 n036"),
    ("markets", "Markets & trading", "▲", "#60a5fa",
     "q5 m002 m003 m008 m009 m011 m012 m014 m028 m039 m041 m046 m051 m054 m060 m061 m062 m063 "
     "m072 m075 m102 m105 d029 d039 d055 n001 n009 n010 n020 a012 a013 a014 a039"),
    ("macro", "Economy & trade", "%", "#2dd4bf",
     "q1 m001 m010 m024 m025 m029 m038 m047 m064 m077 m078 m079 m085 m086 d015 d020 d033 d034 "
     "d054 n017 n033"),
    ("central", "Central banks", "◎", "#f5b942",
     "q3 m033 m036 m037 m056 m059 m066 m070 m089 m100 m101 m107 m108 m111 d026 d041 d048 d060 "
     "n004 n005 n022 n025 a011 a016 a022 a023 a024 a028 a029 a037 a038"),
    ("currencies", "Currencies & world", "€", "#c084fc",
     "m006 m013 m034 m055 m068 m084 m106 d002 d006 d035 d061 n014 n024 n037 a007 a008 a009 "
     "a010 a015 a019"),
    ("crises", "Crises & bubbles", "▼", "#f87171",
     "q7 m027 m049 m050 m053 m065 m082 m097 m098 m099 d001 d003 d004 d005 d007 d008 d013 d014 "
     "d016 d022 d030 d031 d032 d042 d046 d050 d056 n011 n015 n016 n023 n026 n027 n028 n034 n035 "
     "a017 a020 a031 a032"),
    ("history", "History & regulation", "§", "#fb923c",
     "q2 m080 m081 m083 m096 m109 d023 d027 d028 d040 d043 d044 d045 d049 d051 d053 d057 d058 d059"),
    ("companies", "Companies & accounting", "▦", "#38bdf8",
     "q6 m005 m030 m031 m035 m044 m045 m052 m067 m073 m074 m087 m091 m092 m093 m110 d010 d011 "
     "d012 d017 d018 d019 d036 n029 n030 n031 a002 a003 a018"),
    ("crypto", "Crypto", "₿", "#facc15",
     "m040 d009 d021 d024 d025 n003 n012 n019 n032 a001 a026"),
    ("people", "Famous minds", "★", "#f472b6",
     "m069 m076 m088 m094 m095 m103 m104 d037 d038 d052 a004 a005 a006 a021 a025 a027 a030 a033 "
     "a034 a035 a036 a040"),
]

# Three plausible wrong answers for each 'name' question (shown as multiple choice in practice).
NAME_OPTIONS = {
    "q5": ["Broadway", "Fifth Avenue", "Park Avenue"],
    "a001": ["Ethereum", "Litecoin", "Dogecoin"],
    "a002": ["Amazon", "Alphabet", "Adobe"],
    "a003": ["Toyota", "Texas Instruments", "T-Mobile"],
    "a004": ["Charlie Munger", "Peter Lynch", "Carl Icahn"],
    "a005": ["David Ricardo", "John Stuart Mill", "Karl Marx"],
    "a006": ["Jordan Belfort", "Patrick Bateman", "Bud Fox"],
    "a007": ["Rupiah", "Taka", "Ringgit"],
    "a008": ["Sol", "Colón", "Bolívar"],
    "a009": ["Peso", "Cruzeiro", "Escudo"],
    "a010": ["Yen", "Yuan", "Baht"],
    "a011": ["Brussels", "Paris", "Luxembourg"],
    "a012": ["The Curb", "The Big Apple", "The Pit"],
    "a013": ["Stocks & Portfolios", "Securities & Prices", "Smith & Partners"],
    "a014": ["Nikkei 225", "Straits Times", "KOSPI"],
    "a015": ["Vietnam", "Malaysia", "Indonesia"],
    "a016": ["Royal Bank of Scotland", "Bank of Britain", "Lloyds Bank"],
    "a017": ["WorldCom", "Tyco", "ExxonMobil"],
    "a018": ["LinkedIn", "TikTok", "Reddit"],
    "a019": ["Euro", "Swiss mark", "Swiss crown"],
    "a020": ["Charles Ponzi", "Allen Stanford", "Jordan Belfort"],
    "a021": ["Warren Buffett", "Paul Tudor Jones", "Julian Robertson"],
    "a022": ["Jean-Claude Trichet", "Christine Lagarde", "Wim Duisenberg"],
    "a023": ["Alan Greenspan", "Janet Yellen", "Jerome Powell"],
    "a024": ["Christine Lagarde", "Lael Brainard", "Sheila Bair"],
    "a025": ["Charles Schwab", "Peter Lynch", "Edward Johnson"],
    "a026": ["Vitalik Buterin", "Hal Finney", "Nick Szabo"],
    "a027": ["Warren Buffett", "Philip Fisher", "Peter Lynch"],
    "a028": ["Arthur Burns", "Alan Greenspan", "G. William Miller"],
    "a029": ["Paul Volcker", "Ben Bernanke", "Arthur Burns"],
    "a030": ["John Maynard Keynes", "Friedrich Hayek", "Paul Samuelson"],
    "a031": ["Lehman Brothers", "Merrill Lynch", "Goldman Sachs"],
    "a032": ["Bill Ackman", "Ken Griffin", "Carl Icahn"],
    "a033": ["Friedrich Hayek", "Ludwig von Mises", "Joseph Stiglitz"],
    "a034": ["Ken Griffin", "Steve Cohen", "Bill Ackman"],
    "a035": ["Ed Thorp", "David Shaw", "John Nash"],
    "a036": ["Alban Phillips", "Simon Kuznets", "Max Lorenz"],
    "a037": ["Geneva", "Zurich", "Bern"],
    "a038": ["Jean-Claude Trichet", "Mario Draghi", "Jacques Delors"],
    "a039": ["Kristen Visbal", "Jeff Koons", "Keith Haring"],
    "a040": ["Paul Samuelson", "Simon Kuznets", "Milton Friedman"],
}


def main():
    questions = json.loads((ROOT / "data/questions.json").read_text())
    by_id = {q["id"]: q for q in questions}

    themes, seen = [], {}
    for key, label, icon, color, ids in THEMES:
        ids = ids.split()
        for i in ids:
            assert i in by_id, f"unknown id {i} in {key}"
            assert i not in seen, f"{i} in both {seen[i]} and {key}"
            seen[i] = key
        themes.append({"key": key, "label": label, "icon": icon, "color": color, "ids": ids})

    missing = [q["id"] for q in questions if q["id"] not in seen]
    assert not missing, f"questions without a theme: {missing}"

    names = [q["id"] for q in questions if q["type"] == "name"]
    for i in names:
        opts = NAME_OPTIONS.get(i)
        assert opts and len(set(opts)) == 3, f"name question {i} needs 3 wrong options"
        accepted = {a.lower() for a in by_id[i]["accepted"]} | {by_id[i]["display"].lower()}
        assert not accepted & {o.lower() for o in opts}, f"{i}: a wrong option is a correct answer"

    out = {"themes": themes, "nameOptions": {i: NAME_OPTIONS[i] for i in names}}
    (ROOT / "data/practice.json").write_text(json.dumps(out, ensure_ascii=False, indent=1) + "\n")
    for t in themes:
        print(f"{t['label']:<24} {len(t['ids'])}")
    print("total", len(seen))


if __name__ == "__main__":
    main()
