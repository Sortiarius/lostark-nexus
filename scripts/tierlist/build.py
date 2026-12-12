"""Build data/tierlist/tierlist.xlsx from cached raw responses.

Popularity is based on logs only (account share was removed).

Sheets:
  README      method and sources
  Weights     every input the formulas use; edit the blue cells and the workbook recalculates
  Raw_Groups  one row per spec x raid x gate x difficulty, with spread / floor / ceiling ratios
  Scores      per spec: weighted metrics, log count and share, 0-10 scores, plus Python check columns
  TierDraft   0-10 values rounded to 0.5, ready to copy into build frontmatter

The Check (Python) columns hold values computed here; they should match the formula columns in Excel.
"""
import json
import math
import pathlib

from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill
from openpyxl.utils import get_column_letter
from openpyxl.workbook.properties import CalcProperties

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parent.parent
CONFIG = json.loads((HERE / "config.json").read_text(encoding="utf-8"))
RAW_DIR = ROOT / "data" / "tierlist" / "raw"
RAW_ALL_DIR = ROOT / "data" / "tierlist" / "raw_all"  # every log, no CP band; used for popularity
OUT = ROOT / "data" / "tierlist" / "tierlist.xlsx"
OUT_NO_CP = ROOT / "data" / "tierlist" / "tierlist_no-cp.xlsx"

DIFF_WEIGHTS = CONFIG["difficulty_weights"]          # Hard, Nightmare, Level 2, Level 3
METRIC = CONFIG["difficulty_metric_weights"]          # spread_iqr, floor_gap
WINSOR_LO = CONFIG["scale"]["winsor_low_pct"] / 100
WINSOR_HI = CONFIG["scale"]["winsor_high_pct"] / 100
MIN_LOGS = CONFIG["min_logs_per_group"]
RAID_WEIGHTS = CONFIG["raid_weights"]  # Belgardin > Serca > Horizon Cathedral
GATE_SHARE = 0.5


# ---- decoding -------------------------------------------------------------

def unflatten(data: str):
    """Resolve a devalue-style flattened array into plain Python values."""
    vals = json.loads(data)
    memo = {}

    def resolve(i):
        if not isinstance(i, int) or isinstance(i, bool) or i < 0:
            return i if i != -1 else None
        if i in memo:
            return memo[i]
        x = vals[i]
        if isinstance(x, dict):
            out = {}
            memo[i] = out
            for k, v in x.items():
                out[k] = resolve(v)
        elif isinstance(x, list):
            out = []
            memo[i] = out
            out.extend(resolve(v) for v in x)
        else:
            out = x
        memo[i] = out
        return out

    return resolve(vals[0]["_"])


def load_all_counts():
    """Log counts with no CP band, keyed by (raid, gate, difficulty, class, spec)."""
    counts = {}
    for path in RAW_ALL_DIR.glob("*__gate-*__*.json"):
        raw = json.loads(path.read_text(encoding="utf-8"))
        for s in unflatten(raw["data"])["stats"]:
            counts[(raw["raid"], raw["gate"], raw["difficulty"], s["class"], s["spec"])] = s["count"]
    return counts


def load_groups(source_dir):
    groups = []
    all_counts = load_all_counts()
    for path in sorted(source_dir.glob("*__gate-*__*.json")):
        raw = json.loads(path.read_text(encoding="utf-8"))
        for s in unflatten(raw["data"])["stats"]:
            groups.append({
                "all_count": all_counts[(raw["raid"], raw["gate"], raw["difficulty"], s["class"], s["spec"])],
                "raid": raw["raid"], "gate": raw["gate"], "difficulty": raw["difficulty"],
                "class": s["class"], "spec": s["spec"], "count": s["count"],
                "q1": s["q1"], "median": s["median"], "q3": s["q3"], "max": s["max"],
                "lower": s["lowerWhisker"], "upper": s["upperWhisker"],
            })
    return groups


# ---- python twin of the formulas -----------------------------------------

def excel_percentile(values, p):
    """Inclusive percentile, matching Excel PERCENTILE."""
    xs = sorted(values)
    k = (len(xs) - 1) * p
    lo = int(k)
    hi = min(lo + 1, len(xs) - 1)
    return xs[lo] + (xs[hi] - xs[lo]) * (k - lo)


def excel_percentrank(values, x):
    """Legacy PERCENTRANK: share of values strictly below x, truncated to 3 decimals as Excel does."""
    return math.floor(sum(1 for v in values if v < x) / (len(values) - 1) * 1000) / 1000


def scale(values, x):
    lo = excel_percentile(values, WINSOR_LO)
    hi = excel_percentile(values, WINSOR_HI)
    raw = max(0.0, min(10.0, (x - lo) / (hi - lo) * 10))
    return math.floor(raw * 2 + 0.5) / 2


# ---- workbook helpers ----------------------------------------------------

HEADER_FILL = PatternFill("solid", fgColor="DDE3F0")
INPUT_FONT = Font(color="1F4E9D", bold=True)


def header(ws, names):
    ws.append(names)
    for cell in ws[1]:
        cell.font = Font(bold=True)
        cell.fill = HEADER_FILL
    ws.freeze_panes = "A2"  # string form: creates no cell, so data starts at row 2


def autosize(ws, widths):
    for i, w in enumerate(widths, start=1):
        ws.column_dimensions[get_column_letter(i)].width = w


def main(no_cp: bool = False):
    # no_cp: every metric (difficulty, ceiling, popularity) uses all logs, with no CP band.
    source = RAW_ALL_DIR if no_cp else RAW_DIR
    out_path = OUT_NO_CP if no_cp else OUT
    groups = load_groups(source)
    specs = sorted({(g["class"], g["spec"]) for g in groups})
    wb = Workbook()
    # Recalculate every formula when the file opens, so edited weights take effect.
    wb.calculation = CalcProperties(fullCalcOnLoad=True)

    # ---- README
    ws = wb.active
    ws.title = "README"
    readme = [
        "Tier list data: lostark.bible raid stats (nDPS), Belgardin / Serca / Horizon Cathedral",
        f"Patch: {CONFIG['patch']}. Gear filter: combat power bands per raid and difficulty (see Raw_Groups).",
        "Source: raidStatsSearch remote endpoint (per-spec quartiles, whiskers, log counts).",
        "",
        "Metrics per group (spec x raid x gate x difficulty):",
        "  Spread  = (Q3 - Q1) / median. Wide spread = results depend on execution.",
        "  Floor   = (median - lower whisker) / median. Large floor gap = poor play is punished hard.",
        "  Ceiling = upper whisker / median.",
        "  The endpoint returns only the top 25 logs per spec, so quartiles and whiskers are used instead of per-log percentiles.",
        "",
        "Raid weights: Belgardin 0.5, Serca 0.3, Horizon Cathedral 0.2. Within a raid Nightmare / Level 3 is 0.6 and Hard / Level 2 is 0.4. Gate 1 and Gate 2 split each difficulty evenly.",
        "Groups with fewer than the minimum logs get weight 0 and are flagged LOW N.",
        "Difficulty raw = spread weight x spread + floor weight x floor.",
        "Ceiling raw = ceiling ratio.",
        "Popularity raw = percent rank of the spec's raid-weighted count of ALL logs (no CP band) among specs. Account share was removed.",
        "Scores 0-10 = min-max over the specs after winsorising at the Weights percentiles, rounded to 0.5.",
        "",
        "Edit blue cells on the Weights sheet; everything else recalculates when the file opens.",
        "Static check columns (far right of Scores) are fixed numbers from build.py. They do NOT update when weights change; use the 0-10 columns instead.",
    ]
    for line in readme:
        ws.append([line])
    ws.column_dimensions["A"].width = 130

    # ---- Weights (rows looked up by name, so removing an input can't shift references)
    wsw = wb.create_sheet("Weights")
    wsw.append(["Input", "Value", "Note"])
    for c in wsw[1]:
        c.font = Font(bold=True)
    weight_rows = [
        ("Hard", DIFF_WEIGHTS["Hard"], "Within a raid"),
        ("Nightmare", DIFF_WEIGHTS["Nightmare"], "Within a raid; heavier because it is harder"),
        ("Level 2", DIFF_WEIGHTS["Level 2"], "Horizon Cathedral"),
        ("Level 3", DIFF_WEIGHTS["Level 3"], "Horizon Cathedral"),
        ("Raid weight: Belgardin", RAID_WEIGHTS["Belgardin"], "Applies to difficulty, ceiling and log counts"),
        ("Raid weight: Serca", RAID_WEIGHTS["Serca"], "Applies to difficulty, ceiling and log counts"),
        ("Raid weight: Horizon Cathedral", RAID_WEIGHTS["Horizon Cathedral"], "Applies to difficulty, ceiling and log counts"),
        ("Gate share (each)", GATE_SHARE, "Gate 1 and Gate 2 split each difficulty"),
        ("Spread weight (difficulty)", METRIC["spread_iqr"], ""),
        ("Floor weight (difficulty)", METRIC["floor_gap"], ""),
        ("Minimum logs per group", MIN_LOGS, "Groups below this get weight 0"),
        ("Winsor low percentile", WINSOR_LO, ""),
        ("Winsor high percentile", WINSOR_HI, ""),
    ]
    row_of = {}
    for label, value, note in weight_rows:
        wsw.append([label, value, note])
        wsw.cell(row=wsw.max_row, column=2).font = INPUT_FONT
        row_of[label] = wsw.max_row
    W = {k: f"Weights!$B${v}" for k, v in row_of.items()}
    autosize(wsw, [30, 12, 50])

    # ---- Raw_Groups
    wsr = wb.create_sheet("Raw_Groups")
    header(wsr, ["Raid", "Gate", "Difficulty", "Class", "Spec", "Logs", "Q1", "Median", "Q3", "Max",
                 "Lower whisker", "Upper whisker", "Spread (IQR/med)", "Floor gap", "Ceiling ratio",
                 "Group weight", "Low N flag", "Raid weight", "All-logs count (popularity)"])
    raw_first = 2
    group_weight = {}
    for g in groups:
        r = wsr.max_row + 1
        diff_ref = W[g["difficulty"]]
        wsr.append([g["raid"], g["gate"], g["difficulty"], g["class"], g["spec"], g["count"],
                    g["q1"], g["median"], g["q3"], g["max"], g["lower"], g["upper"],
                    f"=(I{r}-G{r})/H{r}", f"=(H{r}-K{r})/H{r}", f"=L{r}/H{r}",
                    f"=IF(F{r}>={W['Minimum logs per group']},{diff_ref}*R{r}*{W['Gate share (each)']},0)",
                    f'=IF(F{r}<{W["Minimum logs per group"]},"LOW N","")',
                    f"={W['Raid weight: ' + g['raid']]}", g["all_count"]])
        diff_value = DIFF_WEIGHTS[g["difficulty"]]
        group_weight[id(g)] = diff_value * RAID_WEIGHTS[g["raid"]] * GATE_SHARE if g["count"] >= MIN_LOGS else 0.0
    raw_last = wsr.max_row
    autosize(wsr, [18, 9, 11, 14, 24, 8, 16, 16, 16, 16, 16, 16, 16, 12, 14, 14, 12])

    # ---- Python twin: per-spec weighted metrics
    spec_metrics = {}
    for cls, spec in specs:
        rows = [g for g in groups if g["class"] == cls and g["spec"] == spec]
        wsum = sum(group_weight[id(g)] for g in rows)
        if wsum == 0:
            continue
        spec_metrics[(cls, spec)] = {
            "spread": sum(group_weight[id(g)] * (g["q3"] - g["q1"]) / g["median"] for g in rows) / wsum,
            "floor": sum(group_weight[id(g)] * (g["median"] - g["lower"]) / g["median"] for g in rows) / wsum,
            "ceil": sum(group_weight[id(g)] * g["upper"] / g["median"] for g in rows) / wsum,
            "logs": sum(RAID_WEIGHTS[g["raid"]] * g["all_count"] for g in rows),
        }
    scored = [k for k in specs if k in spec_metrics]

    diff_py = {k: METRIC["spread_iqr"] * m["spread"] + METRIC["floor_gap"] * m["floor"] for k, m in spec_metrics.items()}
    ceil_py = {k: m["ceil"] for k, m in spec_metrics.items()}
    logs_py = {k: m["logs"] for k, m in spec_metrics.items()}
    pop_py = {k: excel_percentrank(list(logs_py.values()), logs_py[k]) for k in scored}

    # Python twin of the band + tiebreak used in the Scores sheet.
    def bands_and_sort(raw_by_spec):
        values = list(raw_by_spec.values())
        bands = {k: scale(values, v) for k, v in raw_by_spec.items()}
        return bands
    diff_final = bands_and_sort({k: diff_py[k] for k in scored})
    ceil_final = bands_and_sort({k: ceil_py[k] for k in scored})
    pop_final = bands_and_sort({k: pop_py[k] for k in scored})
    final_py = {k: {"diff": diff_final[k], "ceil": ceil_final[k], "pop": pop_final[k]} for k in scored}
    rank_py = {
        name: {k: 1 + sum(1 for j in scored if raw[j] > raw[k]) for k in scored}
        for name, raw in [("diff", diff_py), ("ceil", ceil_py), ("pop", pop_py)]
    }

    # ---- Scores
    wss = wb.create_sheet("Scores")
    header(wss, ["Class", "Spec", "Weighted log count (all logs)", "Log share",
                 "Spread (wtd)", "Floor gap (wtd)", "Ceiling ratio (wtd)",
                 "Difficulty raw", "Ceiling raw", "Popularity raw",
                 "Difficulty 0-10", "Ceiling 0-10", "Popularity 0-10",
                 "Static check: difficulty (Python, does not update)", "Static check: ceiling (Python, does not update)", "Static check: popularity (Python, does not update)",
                 "Difficulty band", "Ceiling band", "Popularity band",
                 "Difficulty rank", "Ceiling rank", "Popularity rank"])
    first = 2
    last = first + len(scored) - 1
    Spec = f"Raw_Groups!$E${raw_first}:$E${raw_last}"
    P = f"Raw_Groups!$P${raw_first}:$P${raw_last}"

    def col(c):
        return f"${c}${first}:${c}${last}"

    def wavg(src_col, r):
        num = f"SUMPRODUCT(({Spec}=B{r})*{P}*Raw_Groups!${src_col}${raw_first}:${src_col}${raw_last})"
        den = f"SUMPRODUCT(({Spec}=B{r})*{P})"
        return f'=IFERROR({num}/{den},"")'

    def band(raw_c, r):
        """0-10 score rounded to the nearest 0.5: the band a spec falls in."""
        lo = f"PERCENTILE({col(raw_c)},{W['Winsor low percentile']})"
        hi = f"PERCENTILE({col(raw_c)},{W['Winsor high percentile']})"
        return f"=ROUND(MAX(0,MIN(10,({raw_c}{r}-{lo})/({hi}-{lo})*10))*2,0)/2"

    def rank(raw_c, r):
        """1 = highest raw value. Exact order, with no fractions in the displayed scores."""
        return f"=RANK({raw_c}{r},{col(raw_c)},0)"

    for i, (cls, spec) in enumerate(scored):
        r = first + i
        m = spec_metrics[(cls, spec)]
        wss.append([
            cls, spec,
            f"=SUMPRODUCT(({Spec}=B{r})*Raw_Groups!$R${raw_first}:$R${raw_last}*Raw_Groups!$S${raw_first}:$S${raw_last})",
            f"=C{r}/SUM({col('C')})",
            wavg("M", r), wavg("N", r), wavg("O", r),
            f"={W['Spread weight (difficulty)']}*E{r}+{W['Floor weight (difficulty)']}*F{r}",
            f"=G{r}",
            f"=PERCENTRANK({col('C')},C{r})",
            f"=Q{r}", f"=R{r}", f"=S{r}",
            None, None, None,
            band("H", r), band("I", r), band("J", r),
            rank("H", r), rank("I", r), rank("J", r),
        ])
        # Python check values, computed with the same formulas.
        wss.cell(row=r, column=14, value=final_py[(cls, spec)]["diff"])
        wss.cell(row=r, column=15, value=final_py[(cls, spec)]["ceil"])
        wss.cell(row=r, column=16, value=final_py[(cls, spec)]["pop"])
    autosize(wss, [14, 24, 13, 11, 13, 13, 16, 14, 13, 14, 14, 14, 14, 22, 22, 24, 12, 12, 12, 12, 12, 12])
    wss.auto_filter.ref = f"A1:V{last}"

    # ---- TierDraft
    wst = wb.create_sheet("TierDraft")
    header(wst, ["Class", "Spec", "Difficulty", "Ceiling", "Popularity",
                 "Difficulty rank", "Ceiling rank", "Popularity rank", "Manual override", "Frontmatter"])
    for i, (cls, spec) in enumerate(scored):
        r = first + i
        # Look up by spec name, not row number, so sorting TierDraft keeps every value on its spec.
        def look(c):
            return f"=INDEX(Scores!${c}$2:${c}${last},MATCH(B{r},Scores!$B$2:$B${last},0))"
        wst.append([cls, spec, look("K"), look("L"), look("M"),
                    look("T"), look("U"), look("V"), "",
                    f'="difficulty: "&TEXT(C{r},"0.0")&CHAR(10)&"ceiling: "&TEXT(D{r},"0.0")&CHAR(10)&"popularity: "&TEXT(E{r},"0.0")'])
    autosize(wst, [14, 24, 12, 12, 12, 16, 14, 16, 16, 40])
    wst.auto_filter.ref = f"A1:J{last}"

    out_path.parent.mkdir(parents=True, exist_ok=True)
    wb.save(out_path)
    print(f"wrote {out_path}")
    print(f"groups: {len(groups)}, specs scored: {len(scored)}")


if __name__ == "__main__":
    import sys
    main(no_cp="--no-cp" in sys.argv)
