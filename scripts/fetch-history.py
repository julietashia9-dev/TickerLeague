"""Fetch weekly closing prices from Binance's public market data into data/history.json."""
import datetime as dt, json, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor

HOST = "https://data-api.binance.vision/api/v3/klines"
PAIRS = {"XLM": "XLMUSDT", "SolvBTC": "BTCUSDT", "EURC": "EURUSDT", "MXN": "USDTMXN", "BRL": "USDTBRL"}
START = dt.datetime(2025, 9, 22, tzinfo=dt.timezone.utc)
END = dt.datetime(2026, 5, 18, tzinfo=dt.timezone.utc)

def fetch(item):
    name, pair = item
    ms = lambda d: int(d.timestamp() * 1000)
    url = f"{HOST}?symbol={pair}&interval=1w&startTime={ms(START)}&endTime={ms(END)-1}&limit=100"
    with urllib.request.urlopen(url, timeout=30) as r:
        return name, {dt.datetime.fromtimestamp(k[0] / 1000, dt.timezone.utc).date().isoformat(): k[4] for k in json.load(r)}

with ThreadPoolExecutor(4) as pool:
    closes = dict(pool.map(fetch, PAIRS.items()))
weeks = sorted(set.intersection(*(set(c) for c in closes.values())))
json.dump({
    "source": "Binance public market data, weekly closes, UTC",
    "fetched": dt.date.today().isoformat(),
    "assumed_yearly_return": {"USDY": 0.037, "CETES": 0.07, "TESOURO": 0.13},
    "note": "week = Monday the week opened; close = price when that week ended",
    "weeks": weeks,
    "closes": {n: [c[w] for w in weeks] for n, c in closes.items()},
}, open(sys.argv[1] if len(sys.argv) > 1 else "data/history.json", "w"), indent=1)
print(len(weeks), weeks[0], weeks[-1])
