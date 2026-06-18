import json
import re
from pathlib import Path

import xlrd
from openpyxl import load_workbook

ROOT = Path(r"D:/A-project/mrs")
SOURCE_DIR = Path(r"D:/A-project")
DATA_DIR = ROOT / "mrs-server" / "data"
DATA_DIR.mkdir(parents=True, exist_ok=True)

MATERIAL_XLS = next(SOURCE_DIR.glob("*.xls"))
RULE_XLSX = next(SOURCE_DIR.glob("*.xlsx"))

CATEGORY_RULES = [
    ("电气照明", ["灯", "空开", "漏电", "接触器", "电缆", "插座", "开关", "筒灯", "射灯", "镇流", "配电", "断路器", "铜鼻子", "电表", "线槽", "LED", "照明", "继电器"]),
    ("给排水", ["PPR", "PVC", "水龙头", "阀", "下水", "三角阀", "软管", "弯头", "三通", "排水", "管", "水带", "法兰", "地漏", "球阀", "闸阀", "止回", "龙头", "漏斗"]),
    ("门窗木作", ["门", "锁", "合页", "抽屉", "滑道", "柜", "铰链", "锁体", "插销", "闭门器", "门吸", "把手", "木", "床", "桌", "椅"]),
    ("热水", ["热水", "花洒", "淋浴", "混水", "阀芯", "加热", "锅炉", "恒温"]),
    ("直饮水", ["直饮", "滤芯", "净水", "饮水机", "RO", "纯水", "水机"]),
    ("门禁安防", ["门禁", "刷卡", "读卡", "电磁", "磁力锁", "开门", "闭门", "安防", "监控", "报警"]),
    ("消防绿化", ["消防", "喷淋", "烟感", "灭火", "绿化", "修剪", "白蚁", "草坪", "消防栓"]),
    ("五金工具", ["钻头", "切割片", "膨胀", "扳手", "铁丝", "钢管", "钢槽", "螺丝", "螺母", "钉", "卡箍", "包箍", "拉玛", "锯", "工具"])
]

DEFAULT_CATEGORY = "综合耗材"
BASE_PRICE = {
    "电气照明": 28,
    "给排水": 18,
    "门窗木作": 22,
    "热水": 35,
    "直饮水": 60,
    "门禁安防": 45,
    "消防绿化": 40,
    "五金工具": 16,
    "综合耗材": 12,
}
BASE_STOCK = {
    "电气照明": 40,
    "给排水": 35,
    "门窗木作": 30,
    "热水": 18,
    "直饮水": 12,
    "门禁安防": 16,
    "消防绿化": 10,
    "五金工具": 24,
    "综合耗材": 20,
}
KNOWN_UNITS = ["个", "根", "条", "套", "支", "片", "把", "副", "盒", "米", "卷", "桶", "台", "捆", "只", "张", "块", "袋", "瓶", "包", "组"]


def clean_text(value: str) -> str:
    return re.sub(r"\s+", " ", str(value or "").strip())


def pick_category(text: str) -> str:
    for name, keywords in CATEGORY_RULES:
        if any(keyword in text for keyword in keywords):
            return name
    return DEFAULT_CATEGORY


def infer_price(text: str, category: str, index: int) -> float:
    base = BASE_PRICE.get(category, 12)
    if any(token in text for token in ["滤芯", "读卡器", "接触器", "空开", "烟感"]):
        base += 18
    elif any(token in text for token in ["阀芯", "锁体", "闭门器", "花洒"]):
        base += 8
    elif any(token in text for token in ["螺丝", "钻头", "切割片", "膨胀"]):
        base -= 4
    base += (index % 5) * 1.5
    return round(max(2, base), 2)


def infer_stock(category: str, index: int) -> tuple[int, int, int]:
    stock = BASE_STOCK.get(category, 20) + (index % 7)
    min_stock = max(2, int(stock * 0.25))
    max_stock = max(stock + 20, int(stock * 2.5))
    return stock, min_stock, max_stock


def split_material(raw: str) -> tuple[str, str, str, str]:
    original = clean_text(raw)
    text = original
    unit = "个"
    if "/" in text:
        left, right = text.rsplit("/", 1)
        candidate = clean_text(right)
        if candidate and len(candidate) <= 8:
            unit = candidate
            text = clean_text(left)
    for known in KNOWN_UNITS:
        if unit.startswith(known):
            unit = known
            break

    alias_marks = re.findall(r"[（(]([^）)]+)[）)]", text)
    alias = ""
    filtered_marks = []
    for mark in alias_marks:
        mark = clean_text(mark)
        if len(mark) <= 2 and re.fullmatch(r"[\u4e00-\u9fa5A-Za-z]+", mark):
            alias = mark
        else:
            filtered_marks.append(mark)
    text = re.sub(r"[（(][^）)]+[）)]", "", text).strip()

    model_parts = filtered_marks[:]
    bracket_models = re.findall(r"【([^】]+)】", original)
    model_parts.extend([clean_text(item) for item in bracket_models if clean_text(item)])
    text = re.sub(r"【[^】]+】", "", text).strip()

    return text, " / ".join(dict.fromkeys([item for item in model_parts if item])), unit, alias


def build_material_seed():
    book = xlrd.open_workbook(str(MATERIAL_XLS))
    sheet = book.sheet_by_index(0)
    materials = []
    categories_used = []
    for row_index in range(sheet.nrows):
        raw_name = clean_text(sheet.cell_value(row_index, 1)) if sheet.ncols > 1 else ""
        serial = clean_text(sheet.cell_value(row_index, 0))
        if not raw_name or raw_name == "材料名称及型号":
            continue
        name, model, unit, alias = split_material(raw_name)
        category = pick_category(name + model)
        price = infer_price(name + model, category, len(materials))
        stock, min_stock, max_stock = infer_stock(category, len(materials))
        materials.append({
            "id": f"MAT-{len(materials)+1:04d}",
            "name": name,
            "model": model,
            "unit": unit,
            "categoryName": category,
            "supplierName": "校园后勤物资中心",
            "price": price,
            "stock": stock,
            "minStock": min_stock,
            "maxStock": max_stock,
            "sourceSerial": serial,
            "sourceText": raw_name,
            "sourceAlias": alias,
        })
        categories_used.append(category)
    categories = [
        {"id": f"cat-{index:02d}", "name": name}
        for index, name in enumerate(dict.fromkeys(categories_used), start=1)
    ]
    return {"categories": categories, "materials": materials}


def build_trade_seed():
    wb = load_workbook(str(RULE_XLSX), data_only=True)
    ws = wb[wb.sheetnames[0]]
    trades = []
    for row in list(ws.iter_rows(values_only=True))[2:]:
        seq, name, core, dispatch = [(clean_text(item) if item is not None else "") for item in row[:4]]
        if not name:
            continue
        visible = "不向用户展示" not in dispatch and name not in {"仓库负责人", "对账管理员", "超级管理员"}
        executable = name not in {"仓库负责人", "对账管理员", "超级管理员"}
        if "按责任区" in dispatch:
            dispatch_mode = "area-load"
        elif "轮流接单" in dispatch:
            dispatch_mode = "rotation"
        elif "直接派单" in dispatch:
            dispatch_mode = "direct"
        elif "转单" in dispatch:
            dispatch_mode = "transfer-only"
        else:
            dispatch_mode = "none"
        trades.append({
            "id": f"trade-{len(trades)+1:02d}",
            "seq": seq,
            "name": name,
            "description": core,
            "dispatchNote": dispatch,
            "dispatchMode": dispatch_mode,
            "visibleToReporter": visible,
            "enabled": executable,
            "isOperational": executable,
        })
    routing_rules = {
        "specialKeywords": {
            "疏通": {"keywords": ["疏通", "堵塞", "下水", "地漏堵", "马桶堵"], "mode": "rotation", "targetTrades": ["水电维修", "木工维修"]},
            "漏水": {"keywords": ["漏水", "渗水", "滴水", "冒水"], "mode": "inspect-first", "initialTrade": "水电维修", "transferTrades": ["防水维修"]},
            "空调": {"keywords": ["空调", "制冷", "制热", "外机", "挂机"], "mode": "inspect-first", "initialTrade": "水电维修", "transferTrades": ["空调维修"]}
        }
    }
    return {"trades": trades, "routingRules": routing_rules}


material_seed = build_material_seed()
trade_seed = build_trade_seed()
(DATA_DIR / "materials.seed.json").write_text(json.dumps(material_seed, ensure_ascii=False, indent=2), encoding="utf-8")
(DATA_DIR / "trade-rules.seed.json").write_text(json.dumps(trade_seed, ensure_ascii=False, indent=2), encoding="utf-8")
print(f"materials: {len(material_seed['materials'])}")
print(f"categories: {len(material_seed['categories'])}")
print(f"trades: {len(trade_seed['trades'])}")