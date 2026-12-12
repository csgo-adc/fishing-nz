#!/usr/bin/env python3
"""Build and validate the offline Fishing Skills catalog (`data/fishing_skills.json`)
and synchronize copies to Android assets, iOS Resources, and Worker seed JSON.

Usage:
  python3 tools/build_fishing_skills.py          # build & copy
  python3 tools/build_fishing_skills.py --check  # validate & check parity
"""

from __future__ import annotations

import argparse
import datetime as dt
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT_CANONICAL = ROOT / "data/fishing_skills.json"
TARGETS = [
    OUT_CANONICAL,
    ROOT / "app/src/main/assets/fishing_skills.json",
    ROOT / "iosApp/CatchCheckNZ/Resources/fishing_skills.json",
    ROOT / "server/fishial-proxy/src/skills-seed.json",
]

LANGS = ("zh-Hans", "zh-Hant", "ko", "hi")
VALID_DIFFICULTIES = {"beginner", "intermediate", "advanced"}
VALID_MEDIA_TYPES = {"vector", "video", "gif", "image"}
VALID_SHAPE_KINDS = {"path", "circle", "hook", "fish", "arrow", "label"}
VALID_COLORS = {"line", "tag", "leader", "metal", "accent", "danger", "muted"}
VALID_ANIMS = {"none", "draw", "fade", "pulse"}
SLUG_RE = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")

UPDATED_AT = "2026-12-13T00:00:00Z"


def pt(x: float, y: float) -> list[float]:
    return [round(x, 1), round(y, 1)]


def p_line(points, color="line", width=3.4, smooth=True, closed=False, dashed=False,
           fill=False, opacity=1.0, under_gap=False, animate="none", delay=0.0, span=0.8):
    s = {"kind": "path", "points": points, "color": color, "width": width}
    if smooth:
        s["smooth"] = True
    if closed:
        s["closed"] = True
    if dashed:
        s["dashed"] = True
    if fill:
        s["fill"] = True
    if opacity != 1.0:
        s["opacity"] = opacity
    if under_gap:
        s["underGap"] = True
    if animate != "none":
        s["animate"] = animate
        s["delay"] = delay
        s["span"] = span
    return s


def p_circle(cx, cy, r, color="metal", width=2.8, fill=False, dashed=False, opacity=1.0,
             animate="none", delay=0.0, span=0.6):
    s = {"kind": "circle", "cx": cx, "cy": cy, "r": r, "color": color, "width": width}
    if fill:
        s["fill"] = True
    if dashed:
        s["dashed"] = True
    if opacity != 1.0:
        s["opacity"] = opacity
    if animate != "none":
        s["animate"] = animate
        s["delay"] = delay
        s["span"] = span
    return s


def p_hook(x, y, scale=1.0, rotation=0.0, circle=False, color="metal"):
    return {"kind": "hook", "x": x, "y": y, "scale": scale, "rotation": rotation, "circle": circle, "color": color}


def p_fish(x, y, scale=1.0, flip=False, color="line"):
    return {"kind": "fish", "x": x, "y": y, "scale": scale, "flip": flip, "color": color}


def p_arrow(points, color="accent", width=2.6, animate="draw", delay=0.25, span=0.55):
    s = {"kind": "arrow", "points": points, "color": color, "width": width}
    if animate != "none":
        s["animate"] = animate
        s["delay"] = delay
        s["span"] = span
    return s


def p_label(x, y, text, color="muted", align="center", animate="fade", delay=0.15):
    s = {"kind": "label", "x": x, "y": y, "text": text, "color": color, "align": align}
    if animate != "none":
        s["animate"] = animate
        s["delay"] = delay
    return s


def p_swivel(cx, cy):
    """Helper returning shapes for a compact barrel swivel."""
    return [
        p_circle(cx - 10, cy, 4.5, "metal", 2.4),
        p_line([[cx - 6, cy - 3], [cx + 6, cy - 3], [cx + 6, cy + 3], [cx - 6, cy + 3]],
               color="metal", width=2.2, smooth=False, closed=True, fill=True, opacity=0.35),
        p_circle(cx + 10, cy, 4.5, "metal", 2.4),
    ]


def p_sinker_ball(cx, cy, r=10):
    return [
        p_circle(cx, cy, r, "metal", 2.4, fill=True, opacity=0.28),
        p_circle(cx, cy, r, "metal", 2.4),
    ]


CATEGORIES = [
    {
        "id": "knots",
        "slug": "knots",
        "name": "Knots",
        "icon": "knot",
        "sort_order": 0,
        "translations": {
            "zh-Hans": {"name": "鱼结"},
            "zh-Hant": {"name": "魚結"},
            "ko": {"name": "매듭"},
            "hi": {"name": "गाँठें"},
        },
    },
    {
        "id": "rigs",
        "slug": "rigs",
        "name": "NZ Rigs",
        "icon": "rig",
        "sort_order": 1,
        "translations": {
            "zh-Hans": {"name": "新西兰钓组"},
            "zh-Hant": {"name": "紐西蘭釣組"},
            "ko": {"name": "NZ 채비"},
            "hi": {"name": "NZ रिग्स"},
        },
    },
    {
        "id": "care-safety",
        "slug": "care-safety",
        "name": "Fish Care & Safety",
        "icon": "safety",
        "sort_order": 2,
        "translations": {
            "zh-Hans": {"name": "护鱼与安全"},
            "zh-Hant": {"name": "護魚與安全"},
            "ko": {"name": "어류 관리 및 안전"},
            "hi": {"name": "मछली देखभाल व सुरक्षा"},
        },
    },
]


def build_skills():
    skills = []

    # 1. Improved Clinch Knot
    skills.append({
        "id": "improved-clinch-knot",
        "slug": "improved-clinch-knot",
        "category_id": "knots",
        "status": "published",
        "sort_order": 0,
        "title": "Improved Clinch Knot",
        "summary": "Classic everyday knot for tying monofilament or fluorocarbon to hooks, swivels, and lures.",
        "difficulty": "beginner",
        "best_for": ["Hooks & swivels", "Monofilament & fluorocarbon", "Up to ~15 kg line"],
        "tips": [
            "Wet the coils with seawater or saliva before pulling tight so friction does not burn the nylon.",
            "Leave a 3–4 mm tag end rather than trimming completely flush.",
            "Not ideal for slick braided line—use a Palomar or Uni knot on braid.",
        ],
        "media_type": "vector",
        "media_url": None,
        "animation": {
            "viewBox": [320, 200],
            "steps": [
                {"duration": 2.4, "shapes": [
                    p_hook(62, 102, 1.0),
                    p_line([[292, 92], [170, 92], [88, 92]], "line", 3.6),
                    p_line([[88, 92], [82, 86], [96, 74], [156, 74]], "tag", 3.4, under_gap=True, animate="draw", delay=0.1, span=0.75),
                    p_arrow([[116, 62], [160, 62]], "accent", delay=0.35),
                    p_label(228, 76, "Main line", "line"),
                    p_label(132, 48, "Tag end", "tag"),
                ]},
                {"duration": 2.8, "shapes": [
                    p_hook(62, 102, 1.0),
                    p_line([[292, 92], [92, 92]], "line", 3.6),
                    p_line([[92, 92], [88, 102], [108, 106], [114, 78], [126, 106], [134, 78], [146, 106], [156, 78], [168, 106], [178, 82]], "tag", 3.4, under_gap=True, animate="draw", delay=0.1, span=0.85),
                    p_arrow([[122, 62], [172, 62]], "accent", delay=0.45),
                    p_label(146, 48, "Wrap 5–7 turns", "accent"),
                ]},
                {"duration": 2.8, "shapes": [
                    p_hook(62, 102, 1.0),
                    p_line([[292, 92], [92, 92]], "line", 3.6),
                    p_line([[92, 92], [90, 106], [108, 106], [116, 78], [126, 106], [134, 78], [146, 106], [156, 78], [168, 106], [176, 86]], "tag", 3.3),
                    p_line([[176, 86], [168, 124], [114, 124], [100, 102]], "tag", 3.4, under_gap=True, animate="draw", delay=0.15, span=0.75),
                    p_arrow([[154, 136], [104, 118]], "accent", delay=0.4),
                    p_label(152, 152, "Pass through bottom loop", "tag"),
                ]},
                {"duration": 2.8, "shapes": [
                    p_hook(62, 102, 1.0),
                    p_line([[292, 92], [92, 92]], "line", 3.6),
                    p_line([[92, 92], [108, 106], [116, 78], [126, 106], [134, 78], [146, 106], [156, 78], [168, 106], [174, 120], [118, 122], [102, 100]], "tag", 3.2),
                    p_line([[102, 100], [122, 134], [186, 134], [192, 112], [218, 112]], "tag", 3.4, under_gap=True, animate="draw", delay=0.15, span=0.75),
                    p_arrow([[178, 146], [220, 126]], "accent", delay=0.45),
                    p_label(182, 164, "Tuck back through big loop", "accent"),
                ]},
                {"duration": 2.4, "shapes": [
                    p_hook(62, 102, 1.0),
                    p_line([[292, 92], [134, 92], [92, 92]], "line", 3.6),
                    p_line([[96, 84], [102, 100], [108, 84], [114, 100], [120, 84], [126, 100]], "tag", 4.0, smooth=False, animate="pulse", delay=0.1, span=0.8),
                    p_line([[126, 94], [142, 78]], "tag", 3.0),
                    p_arrow([[190, 76], [244, 76]], "accent", delay=0.2),
                    p_label(218, 62, "Wet & pull tight", "accent"),
                    p_label(148, 66, "Trim 3 mm", "tag"),
                ]},
            ],
        },
        "steps": [
            {"title": "Thread the hook eye", "description": "Pass 15 cm of tag end through the eye of the hook or swivel.", "media_url": None, "media_type": None},
            {"title": "Wrap 5 to 7 turns", "description": "Spiral the tag end 5–7 times around the standing line (5 turns for heavy mono, 7 for light line).", "media_url": None, "media_type": None},
            {"title": "Pass through the eye loop", "description": "Bring the tag end back down and pass it through the small loop just above the hook eye.", "media_url": None, "media_type": None},
            {"title": "Tuck through the big loop", "description": "Thread the tag end back through the large loop you just formed so it won't slip under load.", "media_url": None, "media_type": None},
            {"title": "Wet, cinch, and trim", "description": "Moisten the knot, pull the main line and tag end tight so coils stack neatly against the eye, and trim to 3 mm.", "media_url": None, "media_type": None},
        ],
        "translations": {
            "zh-Hans": {
                "title": "改良克林奇结",
                "summary": "最常用的基础钓结，适合用尼龙线或碳氟前导线绑钩、八字环与路亚。",
                "best_for": ["鱼钩与八字环", "尼龙线与碳线", "约 15 公斤以下钓线"],
                "tips": [
                    "拉紧前用海水或唾液打湿线圈，避免摩擦生热伤线。",
                    "线头保留 3–4 毫米，不要剪得太齐根。",
                    "PE 编织线较滑不适合此结，编织线请改用帕洛玛结或单结。",
                ],
                "steps": [
                    {"title": "穿过钩眼", "description": "将约 15 厘米线头穿过鱼钩或八字环的环孔。"},
                    {"title": "缠绕 5 至 7 圈", "description": "用线头围绕主线螺旋缠绕 5–7 圈（粗线 5 圈，细线 7 圈）。"},
                    {"title": "穿过钩眼上方小圈", "description": "把线头带回下方，穿过紧靠钩眼的小线环。"},
                    {"title": "回穿大线圈", "description": "再将线头穿回刚刚形成的大线圈中，防止受力滑脱。"},
                    {"title": "打湿拉紧并修剪", "description": "打湿线结，拉紧主线与线头使线圈整齐贴合钩眼，留 3 毫米剪断。"},
                ],
                "labels": {
                    "Main line": "主线",
                    "Tag end": "线头",
                    "Wrap 5–7 turns": "缠绕 5–7 圈",
                    "Pass through bottom loop": "穿过底部小圈",
                    "Tuck back through big loop": "回穿大线圈",
                    "Wet & pull tight": "打湿拉紧",
                    "Trim 3 mm": "留 3 毫米",
                },
            },
            "zh-Hant": {
                "title": "改良克林奇結",
                "summary": "最常用的基礎釣結，適合用尼龍線或碳氟前導線綁鉤、轉環與路亞。",
                "best_for": ["魚鉤與轉環", "尼龍線與碳線", "約 15 公斤以下釣線"],
                "tips": [
                    "拉緊前用海水或唾液沾濕線圈，避免摩擦生熱傷線。",
                    "線頭保留 3–4 毫米，不要剪得太貼根。",
                    "PE 編織線較滑不適合此結，編織線請改用帕洛瑪結或單結。",
                ],
                "steps": [
                    {"title": "穿過鉤眼", "description": "將約 15 厘米線頭穿過魚鉤或轉環的環孔。"},
                    {"title": "纏繞 5 至 7 圈", "description": "用線頭圍繞主線螺旋纏繞 5–7 圈（粗線 5 圈，細線 7 圈）。"},
                    {"title": "穿過鉤眼上方小圈", "description": "把線頭帶回下方，穿過緊靠鉤眼的小線環。"},
                    {"title": "回穿大線圈", "description": "再將線頭穿回剛剛形成的大線圈中，防止受力滑脫。"},
                    {"title": "沾濕拉緊並修剪", "description": "沾濕線結，拉緊主線與線頭使線圈整齊貼合鉤眼，留 3 毫米剪斷。"},
                ],
                "labels": {
                    "Main line": "主線",
                    "Tag end": "線頭",
                    "Wrap 5–7 turns": "纏繞 5–7 圈",
                    "Pass through bottom loop": "穿過底部小圈",
                    "Tuck back through big loop": "回穿大線圈",
                    "Wet & pull tight": "沾濕拉緊",
                    "Trim 3 mm": "留 3 毫米",
                },
            },
            "ko": {
                "title": "개량 클린치 매듭",
                "summary": "모노필라멘트나 카본 목줄을 바늘, 도래, 루어에 묶을 때 쓰는 대표적인 기본 매듭입니다.",
                "best_for": ["바늘 및 도래", "모노/카본 라인", "약 15kg 이하 원줄"],
                "tips": [
                    "조이기 전에 바닷물이나 침으로 적셔 마찰열에 라인이 약해지는 것을 막으세요.",
                    "자투리 라인은 바짝 자르지 말고 3~4mm 남기세요.",
                    "합사(PE)는 미끄러우니 팔로마 매듭이나 유니 매듭을 쓰세요.",
                ],
                "steps": [
                    {"title": "바늘 귀 통과", "description": "자투리 끝을 약 15cm 길이로 바늘 귀나 도래에 통과시킵니다."},
                    {"title": "5~7회 감기", "description": "자투리 라인을 원줄에 5~7번 감습니다(굵은 줄 5회, 가는 줄 7회)."},
                    {"title": "아래 작은 고리 통과", "description": "자투리 끝을 바늘 귀 바로 위쪽의 작은 고리에 통과시킵니다."},
                    {"title": "큰 고리로 되돌려 넣기", "description": "방금 만들어진 큰 고리 안쪽으로 자투리 끝을 다시 통과시켜 풀림을 막습니다."},
                    {"title": "적셔서 조이고 정리", "description": "매듭을 적신 뒤 원줄과 자투리를 당겨 바늘 귀 쪽으로 붙이고 3mm 남기고 자릅니다."},
                ],
                "labels": {
                    "Main line": "원줄",
                    "Tag end": "자투리",
                    "Wrap 5–7 turns": "5~7회 감기",
                    "Pass through bottom loop": "아래 고리 통과",
                    "Tuck back through big loop": "큰 고리 통과",
                    "Wet & pull tight": "적셔서 조이기",
                    "Trim 3 mm": "3mm 남김",
                },
            },
            "hi": {
                "title": "इम्प्रूव्ड क्लिंच नॉट",
                "summary": "मोनो या फ्लोरोकार्बन लाइन को हुक, स्विवेल और ल्यूर से बाँधने की भरोसेमंद रोज़मर्रा की गाँठ।",
                "best_for": ["हुक और स्विवेल", "मोनो व फ्लोरोकार्बन", "लगभग 15 किग्रा तक की लाइन"],
                "tips": [
                    "कसने से पहले गाँठ को समुद्री पानी या लार से गीला करें ताकि घर्षण से लाइन कमजोर न हो।",
                    "सिरा बिल्कुल जड़ से न काटें, 3–4 मिमी छोड़ दें।",
                    "चिकनी ब्रेड लाइन के लिए यह ठीक नहीं—ब्रेड पर पालोमार या यूनी नॉट इस्तेमाल करें।",
                ],
                "steps": [
                    {"title": "हुक आई से निकालें", "description": "हुक या स्विवेल के छेद से लगभग 15 सेमी लाइन का सिरा निकालें।"},
                    {"title": "5 से 7 बार लपेटें", "description": "सिरे को मुख्य लाइन के चारों ओर 5–7 बार लपेटें (मोटी लाइन पर 5, पतली पर 7)।"},
                    {"title": "निचले लूप से निकालें", "description": "सिरे को वापस लाकर हुक आई के ठीक ऊपर बने छोटे लूप से निकालें।"},
                    {"title": "बड़े लूप में वापस डालें", "description": "अभी बने बड़े लूप के अंदर से सिरे को वापस निकालें ताकि दबाव में न फिसले।"},
                    {"title": "गीला कर कसें व काटें", "description": "गाँठ गीली करें, मुख्य लाइन खींचकर घुमाव हुक आई पर बैठाएँ और 3 मिमी छोड़कर काटें।"},
                ],
                "labels": {
                    "Main line": "मुख्य लाइन",
                    "Tag end": "सिरा",
                    "Wrap 5–7 turns": "5–7 लपेटे",
                    "Pass through bottom loop": "निचले लूप से निकालें",
                    "Tuck back through big loop": "बड़े लूप से वापस निकालें",
                    "Wet & pull tight": "गीला कर कसें",
                    "Trim 3 mm": "3 मिमी छोड़ें",
                },
            },
        },
    })

    # 2. Uni Knot
    skills.append({
        "id": "uni-knot",
        "slug": "uni-knot",
        "category_id": "knots",
        "status": "published",
        "sort_order": 1,
        "title": "Uni Knot",
        "summary": "Versatile, strong knot that works on both braid and mono—cinches tight or slides down as a loop.",
        "difficulty": "beginner",
        "best_for": ["Mono, fluorocarbon & braid", "Hooks, lures & sinkers", "Heavy trace"],
        "tips": [
            "For slick braid, make 6–7 turns inside the loop instead of 4–5.",
            "Pull the tag end first to form the knot barrel, then slide the barrel snugly down to the eye with the standing line.",
        ],
        "media_type": "vector",
        "media_url": None,
        "animation": {
            "viewBox": [320, 200],
            "steps": [
                {"duration": 2.4, "shapes": [
                    p_hook(62, 102, 1.0),
                    p_line([[290, 92], [88, 92]], "line", 3.6),
                    p_line([[88, 92], [86, 108], [216, 108]], "tag", 3.4, animate="draw", delay=0.1, span=0.8),
                    p_label(220, 76, "Standing line", "line"),
                    p_label(182, 128, "Parallel tag (15 cm)", "tag"),
                ]},
                {"duration": 2.6, "shapes": [
                    p_hook(62, 102, 1.0),
                    p_line([[290, 92], [88, 92]], "line", 3.6),
                    p_line([[88, 92], [88, 108], [164, 108], [202, 108], [206, 72], [148, 72], [134, 92]], "tag", 3.4, under_gap=True, animate="draw", delay=0.1, span=0.8),
                    p_arrow([[196, 62], [150, 62]], "accent", delay=0.4),
                    p_label(176, 46, "Form a circle over both lines", "accent"),
                ]},
                {"duration": 2.8, "shapes": [
                    p_hook(62, 102, 1.0),
                    p_line([[290, 92], [88, 92]], "line", 3.6),
                    p_line([[88, 92], [88, 108], [198, 108], [204, 72], [146, 72]], "tag", 3.2),
                    p_line([[146, 72], [144, 114], [154, 76], [160, 114], [170, 76], [176, 114], [186, 76], [192, 114], [214, 126]], "tag", 3.4, under_gap=True, animate="draw", delay=0.15, span=0.8),
                    p_arrow([[150, 134], [208, 134]], "accent", delay=0.45),
                    p_label(172, 154, "5 turns inside the loop", "accent"),
                ]},
                {"duration": 2.5, "shapes": [
                    p_hook(62, 102, 1.0),
                    p_line([[290, 92], [172, 92], [92, 92]], "line", 3.6),
                    p_line([[140, 84], [146, 102], [152, 84], [158, 102], [164, 84], [170, 102]], "tag", 4.0, smooth=False),
                    p_line([[170, 94], [198, 120]], "tag", 3.2),
                    p_arrow([[156, 70], [108, 70]], "accent", delay=0.15),
                    p_arrow([[236, 76], [282, 76]], "line", delay=0.25),
                    p_label(134, 54, "Snug barrel, then slide to eye", "accent"),
                ]},
            ],
        },
        "steps": [
            {"title": "Double back 15 cm", "description": "Thread the line through the eye and run ~15 cm parallel alongside the standing line.", "media_url": None, "media_type": None},
            {"title": "Form the Uni loop", "description": "Bring the tag end back over both strands to create a large circle.", "media_url": None, "media_type": None},
            {"title": "Wrap 5 to 7 turns", "description": "Pass the tag end around both parallel lines and through the inside of the circle 5–7 times.", "media_url": None, "media_type": None},
            {"title": "Snug and slide home", "description": "Wet the coils, pull the tag end to snug the barrel, then pull the standing line to slide it tight against the eye.", "media_url": None, "media_type": None},
        ],
        "translations": {
            "zh-Hans": {
                "title": "单结（Uni Knot）",
                "summary": "通用且拉力极高的钓结，尼龙线和 PE 编织线都适用，可拉死也可留小圈。",
                "best_for": ["尼龙线、碳线与 PE 编织线", "鱼钩、路亚与铅坠", "粗号前导线"],
                "tips": [
                    "绑光滑的 PE 编织线时，在圈内缠绕 6–7 圈比 4–5 圈更防滑。",
                    "先轻拉线头把线圈收成筒状，再拉主线把线结滑靠到钩眼上。",
                ],
                "steps": [
                    {"title": "穿孔并列 15 厘米", "description": "将线头穿过钩眼后，与主线平行并列约 15 厘米。"},
                    {"title": "绕出大线圈", "description": "将线头折回盖过两股线，形成一个圆环。"},
                    {"title": "圈内缠绕 5 至 7 圈", "description": "用线头在圆环内部同时包绕两股平行线 5–7 圈。"},
                    {"title": "收紧并滑靠钩眼", "description": "打湿线圈，先拉线头收紧结筒，再拉主线将其顺滑推紧至钩眼。"},
                ],
                "labels": {
                    "Standing line": "主线",
                    "Parallel tag (15 cm)": "平行线头 (15 厘米)",
                    "Form a circle over both lines": "盖过双线绕出圆环",
                    "5 turns inside the loop": "圈内缠绕 5 圈",
                    "Snug barrel, then slide to eye": "先收紧结筒再滑向钩眼",
                },
            },
            "zh-Hant": {
                "title": "單結（Uni Knot）",
                "summary": "通用且拉力極高的釣結，尼龍線和 PE 編織線都適用，可拉死也可留小圈。",
                "best_for": ["尼龍線、碳線與 PE 編織線", "魚鉤、路亞與鉛墜", "粗號前導線"],
                "tips": [
                    "綁光滑的 PE 編織線時，在圈內纏繞 6–7 圈比 4–5 圈更防滑。",
                    "先輕拉線頭把線圈收成筒狀，再拉主線把線結滑靠到鉤眼上。",
                ],
                "steps": [
                    {"title": "穿孔並列 15 厘米", "description": "將線頭穿過鉤眼後，與主線平行並列約 15 厘米。"},
                    {"title": "繞出大線圈", "description": "將線頭折回蓋過兩股線，形成一個圓環。"},
                    {"title": "圈內纏繞 5 至 7 圈", "description": "用線頭在圓環內部同時包繞兩股平行線 5–7 圈。"},
                    {"title": "收緊並滑靠鉤眼", "description": "沾濕線圈，先拉線頭收緊結筒，再拉主線將其順滑推緊至鉤眼。"},
                ],
                "labels": {
                    "Standing line": "主線",
                    "Parallel tag (15 cm)": "平行線頭 (15 厘米)",
                    "Form a circle over both lines": "蓋過雙線繞出圓環",
                    "5 turns inside the loop": "圈內纏繞 5 圈",
                    "Snug barrel, then slide to eye": "先收緊結筒再滑向鉤眼",
                },
            },
            "ko": {
                "title": "유니 매듭",
                "summary": "합사와 모노 모두에 강하고 활용도가 높은 만능 매듭으로, 완전히 조이거나 고리를 남길 수 있습니다.",
                "best_for": ["모노, 카본 및 합사", "바늘, 루어 및 봉돌", "굵은 쇼크리더"],
                "tips": [
                    "미끄러운 합사는 4~5회 대신 6~7회 감아주면 훨씬 안전합니다.",
                    "먼저 자투리를 당겨 매듭 모양을 잡은 뒤, 원줄을 당겨 바늘 귀까지 밀어 붙이세요.",
                ],
                "steps": [
                    {"title": "15cm 나란히 겹치기", "description": "바늘 귀를 통과시킨 뒤 원줄과 나란히 약 15cm 겹칩니다."},
                    {"title": "원형 고리 만들기", "description": "자투리 끝을 두 줄 위로 꺾어 큰 원을 만듭니다."},
                    {"title": "고리 안으로 5~7회 감기", "description": "자투리 끝으로 두 줄을 함께 감싸며 원 안쪽으로 5~7회 통과시킵니다."},
                    {"title": "조여서 바늘 귀로 밀기", "description": "매듭을 적시고 자투리를 당겨 조인 뒤 원줄을 당겨 바늘 귀에 붙입니다."},
                ],
                "labels": {
                    "Standing line": "원줄",
                    "Parallel tag (15 cm)": "나란한 자투리 (15cm)",
                    "Form a circle over both lines": "두 줄 위로 고리 만들기",
                    "5 turns inside the loop": "고리 안에서 5회 감기",
                    "Snug barrel, then slide to eye": "조인 뒤 바늘 귀로 밀기",
                },
            },
            "hi": {
                "title": "यूनी नॉट",
                "summary": "ब्रेड और मोनो दोनों पर बेहद मज़बूत बहुउपयोगी गाँठ—चाहें तो कसें या छोटे लूप की तरह छोड़ें।",
                "best_for": ["मोनो, फ्लोरोकार्बन व ब्रेड", "हुक, ल्यूर और सिंकर", "मोटा ट्रेस"],
                "tips": [
                    "चिकनी ब्रेड लाइन के लिए 4–5 की जगह 6–7 घुमाव लें।",
                    "पहले सिरा खींचकर गाँठ का बैरल बनाएँ, फिर मुख्य लाइन से उसे हुक आई तक सरकाएँ।",
                ],
                "steps": [
                    {"title": "15 सेमी समानांतर रखें", "description": "हुक आई से निकालकर लगभग 15 सेमी सिरा मुख्य लाइन के समानांतर रखें।"},
                    {"title": "बड़ा गोला बनाएँ", "description": "सिरे को दोनों लाइनों के ऊपर मोड़कर एक बड़ा छल्ला बनाएँ।"},
                    {"title": "छल्ले के अंदर 5–7 लपेटे", "description": "सिरे को दोनों समानांतर लाइनों के चारों ओर लपेटते हुए छल्ले के अंदर से 5–7 बार निकालें।"},
                    {"title": "कसकर हुक आई तक सरकाएँ", "description": "गाँठ गीली कर सिरा खींचें, फिर मुख्य लाइन खींचकर गाँठ को हुक आई से सटा दें।"},
                ],
                "labels": {
                    "Standing line": "मुख्य लाइन",
                    "Parallel tag (15 cm)": "समानांतर सिरा (15 सेमी)",
                    "Form a circle over both lines": "दोनों लाइनों पर छल्ला बनाएँ",
                    "5 turns inside the loop": "छल्ले के अंदर 5 लपेटे",
                    "Snug barrel, then slide to eye": "कसकर हुक आई तक सरकाएँ",
                },
            },
        },
    })

    # 3. Palomar Knot
    skills.append({
        "id": "palomar-knot",
        "slug": "palomar-knot",
        "category_id": "knots",
        "status": "published",
        "sort_order": 2,
        "title": "Palomar Knot",
        "summary": "Fast, nearly 100% strength knot and the top pick for braided line on swivels, jigheads, and hooks.",
        "difficulty": "beginner",
        "best_for": ["Braided line (PE)", "Swivels & jigheads", "Drop-shot rigs"],
        "tips": [
            "Make the doubled loop big enough to clear the whole hook or lure easily.",
            "Ensure the two strands lie flat side-by-side without crossing before cinching.",
        ],
        "media_type": "vector",
        "media_url": None,
        "animation": {
            "viewBox": [320, 200],
            "steps": [
                {"duration": 2.4, "shapes": [
                    p_hook(66, 108, 1.0),
                    p_line([[286, 94], [116, 94], [92, 98]], "line", 3.4),
                    p_line([[92, 98], [116, 108], [220, 108]], "tag", 3.2, animate="draw", delay=0.1, span=0.75),
                    p_arrow([[166, 80], [98, 94]], "accent", delay=0.35),
                    p_label(182, 66, "Double 15 cm & pass bight through eye", "accent"),
                ]},
                {"duration": 2.6, "shapes": [
                    p_hook(66, 108, 1.0),
                    p_line([[286, 94], [186, 94], [148, 72], [134, 108], [164, 128], [188, 96]], "line", 3.4),
                    p_line([[188, 96], [198, 78], [134, 72], [112, 106], [94, 102]], "tag", 3.3, under_gap=True, animate="draw", delay=0.15, span=0.8),
                    p_label(166, 52, "Tie loose overhand knot", "accent"),
                ]},
                {"duration": 2.8, "shapes": [
                    p_hook(66, 108, 1.0),
                    p_line([[286, 94], [182, 94], [150, 74], [134, 104], [166, 124], [186, 96]], "line", 3.2),
                    p_line([[134, 104], [90, 146], [56, 148], [40, 122], [58, 92], [94, 96]], "tag", 3.4, under_gap=True, animate="draw", delay=0.15, span=0.8),
                    p_arrow([[114, 134], [62, 158]], "accent", delay=0.45),
                    p_label(184, 152, "Slip loop over entire hook", "tag"),
                ]},
                {"duration": 2.4, "shapes": [
                    p_hook(66, 108, 1.0),
                    p_line([[286, 98], [118, 98], [94, 98]], "line", 3.8),
                    p_circle(104, 98, 8, "tag", 3.4, fill=True, opacity=0.35, animate="pulse", delay=0.1, span=0.8),
                    p_line([[108, 102], [134, 120]], "tag", 3.0),
                    p_arrow([[190, 78], [248, 78]], "accent", delay=0.2),
                    p_label(196, 62, "Wet & pull both strands tight", "accent"),
                ]},
            ],
        },
        "steps": [
            {"title": "Double the line through the eye", "description": "Fold ~15 cm of line to make a loop (bight) and pass the doubled end through the hook eye.", "media_url": None, "media_type": None},
            {"title": "Tie a loose overhand knot", "description": "Tie a simple overhand knot with the doubled line around the standing pair, leaving the hook hanging loosely.", "media_url": None, "media_type": None},
            {"title": "Pass the loop over the hook", "description": "Open the end loop and slip it completely over the bend and point of the hook or lure.", "media_url": None, "media_type": None},
            {"title": "Wet and cinch tight", "description": "Wet the knot, pull both the main line and tag end slowly until seated against the eye, then trim the tag.", "media_url": None, "media_type": None},
        ],
        "translations": {
            "zh-Hans": {
                "title": "帕洛玛结（Palomar）",
                "summary": "结节强度接近 100%，打法极快，是 PE 编织线绑八字环、铅头钩与鱼钩的首选。",
                "best_for": ["PE 编织线", "八字环与铅头钩", "倒吊钓组"],
                "tips": [
                    "双折穿孔时线圈留大一些，方便整只鱼钩或路亚穿过去。",
                    "拉紧前确认两股线平行贴合，不要拧成麻花。",
                ],
                "steps": [
                    {"title": "双折穿过钩眼", "description": "将约 15 厘米钓线对折出线环，把对折端穿过钩眼。"},
                    {"title": "打一个松单结", "description": "用对折双线绕主线打一个普通松单结，让鱼钩自然垂在下方。"},
                    {"title": "线环套过整只鱼钩", "description": "撑开对折线环，套过整只鱼钩或铅头钩。"},
                    {"title": "打湿拉紧并修剪", "description": "打湿线结，同时拉紧主线与线头使之贴紧钩眼，最后剪去多余线头。"},
                ],
                "labels": {
                    "Double 15 cm & pass bight through eye": "对折 15 厘米穿入钩眼",
                    "Tie loose overhand knot": "打松单结",
                    "Slip loop over entire hook": "线圈套过整只钩",
                    "Wet & pull both strands tight": "打湿同时拉紧",
                },
            },
            "zh-Hant": {
                "title": "帕洛瑪結（Palomar）",
                "summary": "結節強度接近 100%，打法極快，是 PE 編織線綁轉環、鉛頭鉤與魚鉤的首選。",
                "best_for": ["PE 編織線", "轉環與鉛頭鉤", "倒吊釣組"],
                "tips": [
                    "雙折穿孔時線圈留大一些，方便整隻魚鉤或路亞穿過去。",
                    "拉緊前確認兩股線平行貼合，不要擰成麻花。",
                ],
                "steps": [
                    {"title": "雙折穿過鉤眼", "description": "將約 15 厘米釣線對折出線環，把對折端穿過鉤眼。"},
                    {"title": "打一個鬆單結", "description": "用對折雙線繞主線打一個普通鬆單結，讓魚鉤自然垂在下方。"},
                    {"title": "線環套過整隻魚鉤", "description": "撐開對折線環，套過整隻魚鉤或鉛頭鉤。"},
                    {"title": "沾濕拉緊並修剪", "description": "沾濕線結，同時拉緊主線與線頭使之貼緊鉤眼，最後剪去多餘線頭。"},
                ],
                "labels": {
                    "Double 15 cm & pass bight through eye": "對折 15 厘米穿入鉤眼",
                    "Tie loose overhand knot": "打鬆單結",
                    "Slip loop over entire hook": "線圈套過整隻鉤",
                    "Wet & pull both strands tight": "沾濕同時拉緊",
                },
            },
            "ko": {
                "title": "팔로마 매듭",
                "summary": "매듭 강도가 거의 100%에 가깝고 빠르게 묶을 수 있어 합사로 도래·지그헤드·바늘을 묶을 때 최고입니다.",
                "best_for": ["PE 합사", "도래 및 지그헤드", "드롭샷 채비"],
                "tips": [
                    "바늘이나 루어 전체를 쉽게 통과시킬 수 있도록 겹친 고리를 넉넉히 남기세요.",
                    "조이기 전에 두 줄이 꼬이지 않고 나란히 놓여 있는지 확인하세요.",
                ],
                "steps": [
                    {"title": "두 줄로 접어 귀 통과", "description": "약 15cm를 반으로 접어 생긴 고리를 바늘 귀에 통과시킵니다."},
                    {"title": "느슨한 홑매듭 묶기", "description": "겹친 두 줄로 바늘을 아래로 둔 채 느슨하게 홑매듭을 한 번 묶습니다."},
                    {"title": "바늘 전체에 고리 씌우기", "description": "끝 고리를 벌려 바늘이나 루어 전체를 통과시켜 넘깁니다."},
                    {"title": "적셔서 양쪽 당겨 조이기", "description": "매듭을 적신 뒤 원줄과 자투리를 천천히 당겨 바늘 귀에 밀착시키고 정리합니다."},
                ],
                "labels": {
                    "Double 15 cm & pass bight through eye": "15cm 접어 귀 통과",
                    "Tie loose overhand knot": "느슨한 홑매듭",
                    "Slip loop over entire hook": "고리로 바늘 넘기기",
                    "Wet & pull both strands tight": "적셔서 양쪽 조이기",
                },
            },
            "hi": {
                "title": "पालोमार नॉट",
                "summary": "तेज़ और लगभग 100% मज़बूती वाली गाँठ—ब्रेड लाइन को स्विवेल, जिगहेड और हुक से बाँधने की पहली पसंद।",
                "best_for": ["ब्रेड लाइन (PE)", "स्विवेल व जिगहेड", "ड्रॉप-शॉट रिग"],
                "tips": [
                    "दोहरी लाइन का लूप इतना बड़ा रखें कि पूरा हुक या ल्यूर आसानी से अंदर निकल सके।",
                    "कसने से पहले सुनिश्चित करें कि दोनों धागे बिना मुड़े बराबर साथ बैठे हैं।",
                ],
                "steps": [
                    {"title": "दोहरी लाइन हुक आई से डालें", "description": "लगभग 15 सेमी लाइन मोड़कर लूप बनाएँ और मोड़े सिरे को हुक आई से निकालें।"},
                    {"title": "ढीली ओवरहैंड गाँठ बाँधें", "description": "दोहरी लाइन से एक साधारण ढीली गाँठ बाँधें जिसमें हुक नीचे लटका रहे।"},
                    {"title": "पूरे हुक के ऊपर लूप डालें", "description": "मुड़े लूप को खोलकर पूरे हुक या ल्यूर के ऊपर से पार करें।"},
                    {"title": "गीला कर कसें व काटें", "description": "गाँठ गीली कर मुख्य लाइन और सिरा धीरे से खींचें और अतिरिक्त सिरा काट दें।"},
                ],
                "labels": {
                    "Double 15 cm & pass bight through eye": "15 सेमी मोड़कर आई से डालें",
                    "Tie loose overhand knot": "ढीली गाँठ बाँधें",
                    "Slip loop over entire hook": "लूप पूरे हुक पर डालें",
                    "Wet & pull both strands tight": "गीला कर दोनों हिस्से कसें",
                },
            },
        },
    })

    # 4. Non-Slip Loop Knot
    skills.append({
        "id": "non-slip-loop-knot",
        "slug": "non-slip-loop-knot",
        "category_id": "knots",
        "status": "published",
        "sort_order": 3,
        "title": "Non-Slip Loop Knot",
        "summary": "Creates a small fixed loop in front of a softbait jighead or hardbody lure so it swims freely.",
        "difficulty": "intermediate",
        "best_for": ["Softbait jigheads", "Hardbody lures & jigs", "Fluorocarbon leaders"],
        "tips": [
            "Keep the loop small (around 8–12 mm) so it doesn't foul on the hook shank.",
            "Use 3–4 wraps on heavy 20–30 lb fluoro and 5–6 wraps on light 8–12 lb leader.",
        ],
        "media_type": "vector",
        "media_url": None,
        "animation": {
            "viewBox": [320, 200],
            "steps": [
                {"duration": 2.4, "shapes": [
                    p_line([[286, 100], [186, 100], [176, 76], [156, 100], [172, 122], [186, 100]], "leader", 3.4),
                    p_line([[156, 100], [92, 100]], "leader", 3.4, animate="draw", delay=0.1, span=0.7),
                    p_label(172, 54, "Loose overhand knot", "accent"),
                    p_label(248, 82, "Leader", "leader"),
                ]},
                {"duration": 2.6, "shapes": [
                    p_hook(56, 104, 0.95),
                    p_line([[286, 100], [186, 100], [176, 76], [156, 100], [172, 122], [186, 100]], "leader", 3.2),
                    p_line([[156, 100], [82, 100], [82, 114], [164, 114]], "tag", 3.4, under_gap=True, animate="draw", delay=0.1, span=0.8),
                    p_arrow([[112, 128], [162, 124]], "accent", delay=0.4),
                    p_label(122, 148, "Through eye, back into overhand", "tag"),
                ]},
                {"duration": 2.8, "shapes": [
                    p_hook(56, 104, 0.95),
                    p_line([[286, 100], [170, 100], [156, 78], [140, 100], [154, 122], [170, 100]], "leader", 3.2),
                    p_line([[140, 100], [82, 100], [82, 114], [148, 114], [176, 86], [184, 116], [194, 86], [202, 116], [212, 86], [222, 116]], "tag", 3.4, under_gap=True, animate="draw", delay=0.15, span=0.8),
                    p_label(198, 62, "Wrap 4 turns above knot", "accent"),
                ]},
                {"duration": 2.8, "shapes": [
                    p_hook(56, 104, 0.95),
                    p_line([[286, 100], [170, 100], [154, 78], [140, 100], [154, 122], [170, 100]], "leader", 3.2),
                    p_line([[140, 100], [82, 100], [82, 114], [148, 114], [176, 86], [184, 116], [194, 86], [202, 116], [212, 86], [220, 114]], "tag", 3.0),
                    p_line([[220, 114], [206, 136], [158, 136], [154, 106]], "tag", 3.4, under_gap=True, animate="draw", delay=0.15, span=0.75),
                    p_arrow([[194, 146], [152, 122]], "accent", delay=0.45),
                    p_label(184, 166, "Back through overhand loop", "tag"),
                ]},
                {"duration": 2.4, "shapes": [
                    p_hook(56, 104, 0.95),
                    p_line([[286, 100], [142, 100]], "leader", 3.6),
                    p_circle(98, 100, 16, "leader", 3.2),
                    p_line([[116, 92], [122, 108], [128, 92], [134, 108], [140, 92]], "tag", 4.0, smooth=False, animate="pulse", delay=0.1, span=0.8),
                    p_line([[140, 102], [152, 118]], "tag", 3.0),
                    p_label(100, 68, "Fixed loop lets lure swim", "accent"),
                ]},
            ],
        },
        "steps": [
            {"title": "Tie a loose overhand knot", "description": "About 15 cm from the tag end, tie an open overhand knot in the leader.", "media_url": None, "media_type": None},
            {"title": "Thread eye & overhand loop", "description": "Pass the tag end through the jighead or lure eye, then back through the overhand loop.", "media_url": None, "media_type": None},
            {"title": "Wrap 4 to 5 turns", "description": "Wrap the tag end 4–5 times around the standing leader just above the overhand knot.", "media_url": None, "media_type": None},
            {"title": "Return through overhand loop", "description": "Pass the tag end back down through the same overhand loop, entering from the same side it exited.", "media_url": None, "media_type": None},
            {"title": "Wet and pull tight", "description": "Moisten, pull the standing leader and tag end firmly to lock a crisp open loop, then trim close.", "media_url": None, "media_type": None},
        ],
        "translations": {
            "zh-Hans": {
                "title": "防滑环结（Non-Slip Loop）",
                "summary": "在软饵铅头钩或硬饵前端留出一个固定不收缩的小圆环，让拟饵泳姿更自然。",
                "best_for": ["软饵铅头钩", "硬饵与铁板", "碳氟前导线"],
                "tips": [
                    "线圈控制在 8–12 毫米左右即可，太大容易挂到钩柄。",
                    "20–30 磅粗前导绕 3–4 圈，8–12 磅细前导绕 5–6 圈。",
                ],
                "steps": [
                    {"title": "打一个松单结", "description": "在距线头约 15 厘米处打一个未收紧的普通单结。"},
                    {"title": "穿钩眼再穿单结圈", "description": "线头穿过铅头钩或路亚环孔后，顺向穿回刚才的松单结圈内。"},
                    {"title": "缠绕 4 至 5 圈", "description": "用线头在单结上方的主线上缠绕 4–5 圈。"},
                    {"title": "穿回单结圈", "description": "把线头从原侧再次穿回同一个单结圈内。"},
                    {"title": "打湿拉紧", "description": "打湿后拉紧主线与线头，留下一个小圆环并剪掉多余线头。"},
                ],
                "labels": {
                    "Loose overhand knot": "松单结",
                    "Leader": "前导线",
                    "Through eye, back into overhand": "穿钩眼并穿回单结圈",
                    "Wrap 4 turns above knot": "单结上方绕 4 圈",
                    "Back through overhand loop": "穿回单结圈",
                    "Fixed loop lets lure swim": "固定小环让路亚泳姿更活",
                },
            },
            "zh-Hant": {
                "title": "防滑環結（Non-Slip Loop）",
                "summary": "在軟餌鉛頭鉤或硬餌前端留出一個固定不收縮的小圓環，讓擬餌泳姿更自然。",
                "best_for": ["軟餌鉛頭鉤", "硬餌與鐵板", "碳氟前導線"],
                "tips": [
                    "線圈控制在 8–12 毫米左右即可，太大容易掛到鉤柄。",
                    "20–30 磅粗前導繞 3–4 圈，8–12 磅細前導繞 5–6 圈。",
                ],
                "steps": [
                    {"title": "打一個鬆單結", "description": "在距線頭約 15 厘米處打一個未收緊的普通單結。"},
                    {"title": "穿鉤眼再穿單結圈", "description": "線頭穿過鉛頭鉤或路亞環孔後，順向穿回剛才的鬆單結圈內。"},
                    {"title": "纏繞 4 至 5 圈", "description": "用線頭在單結上方的主線上纏繞 4–5 圈。"},
                    {"title": "穿回單結圈", "description": "把線頭從原側再次穿回同一個單結圈內。"},
                    {"title": "沾濕拉緊", "description": "沾濕後拉緊主線與線頭，留下一個小圓環並剪掉多餘線頭。"},
                ],
                "labels": {
                    "Loose overhand knot": "鬆單結",
                    "Leader": "前導線",
                    "Through eye, back into overhand": "穿鉤眼並穿回單結圈",
                    "Wrap 4 turns above knot": "單結上方繞 4 圈",
                    "Back through overhand loop": "穿回單結圈",
                    "Fixed loop lets lure swim": "固定小環讓路亞泳姿更活",
                },
            },
            "ko": {
                "title": "논슬립 루프 매듭",
                "summary": "소프트베이트 지그헤드나 하드베이트 앞에 줄어들지 않는 작은 고리를 만들어 자연스러운 액션을 살립니다.",
                "best_for": ["소프트베이트 지그헤드", "하드베이트 및 지그", "카본 쇼크리더"],
                "tips": [
                    "고리 크기는 8~12mm 정도로 작게 유지해야 바늘에 걸리지 않습니다.",
                    "20~30lb 굵은 목줄은 3~4회, 8~12lb 가는 목줄은 5~6회 감으세요.",
                ],
                "steps": [
                    {"title": "느슨한 홑매듭 묶기", "description": "끝에서 약 15cm 위치에 느슨한 홑매듭을 한 번 묶습니다."},
                    {"title": "아이 통과 후 홑매듭 통과", "description": "자투리 끝을 지그헤드나 루어 아이에 통과시킨 뒤 다시 홑매듭 고리로 넣습니다."},
                    {"title": "4~5회 감기", "description": "홑매듭 위쪽 목줄에 자투리 끝을 4~5번 감습니다."},
                    {"title": "다시 홑매듭 통과", "description": "자투리 끝을 처음 들어간 방향과 같은 쪽에서 홑매듭 고리로 되돌려 넣습니다."},
                    {"title": "적셔서 당겨 조이기", "description": "적신 뒤 원줄과 자투리를 단단히 당겨 고리를 고정하고 자투리를 자릅니다."},
                ],
                "labels": {
                    "Loose overhand knot": "느슨한 홑매듭",
                    "Leader": "목줄",
                    "Through eye, back into overhand": "아이 통과 후 매듭 구멍으로",
                    "Wrap 4 turns above knot": "매듭 위 4회 감기",
                    "Back through overhand loop": "홑매듭 구멍으로 다시 통과",
                    "Fixed loop lets lure swim": "고정 고리로 자연스러운 액션",
                },
            },
            "hi": {
                "title": "नॉन-स्लिप लूप नॉट",
                "summary": "सॉफ्टबेट जिगहेड या हार्डबेट ल्यूर के आगे एक छोटा स्थिर लूप बनाता है ताकि ल्यूर स्वाभाविक तैर सके।",
                "best_for": ["सॉफ्टबेट जिगहेड", "हार्डबेट ल्यूर व जिग", "फ्लोरोकार्बन लीडर"],
                "tips": [
                    "लूप लगभग 8–12 मिमी छोटा रखें ताकि हुक के हिस्से में न उलझे।",
                    "20–30 lb भारी लीडर पर 3–4 और 8–12 lb हल्के लीडर पर 5–6 लपेटे लें।",
                ],
                "steps": [
                    {"title": "ढीली ओवरहैंड गाँठ बाँधें", "description": "सिरे से लगभग 15 सेमी दूरी पर लीडर में एक खुली ओवरहैंड गाँठ बाँधें।"},
                    {"title": "आई व ओवरहैंड लूप से निकालें", "description": "सिरे को जिगहेड या ल्यूर की आई से निकालकर वापस ओवरहैंड लूप में डालें।"},
                    {"title": "4 से 5 बार लपेटें", "description": "ओवरहैंड गाँठ के ठीक ऊपर लीडर के चारों ओर सिरे को 4–5 बार लपेटें।"},
                    {"title": "ओवरहैंड लूप में वापस डालें", "description": "सिरे को उसी तरफ से वापस उसी ओवरहैंड लूप के अंदर से निकालें।"},
                    {"title": "गीला कर कसें", "description": "लाइन गीली करें, मुख्य लीडर व सिरा मज़बूती से खींचकर खुला लूप पक्का करें और सिरा काटें।"},
                ],
                "labels": {
                    "Loose overhand knot": "ढीली ओवरहैंड गाँठ",
                    "Leader": "लीडर",
                    "Through eye, back into overhand": "आई से निकालकर लूप में डालें",
                    "Wrap 4 turns above knot": "गाँठ के ऊपर 4 लपेटे",
                    "Back through overhand loop": "वापस ओवरहैंड लूप से निकालें",
                    "Fixed loop lets lure swim": "स्थिर लूप से ल्यूर बेहतर तैरता है",
                },
            },
        },
    })

    # 5. Double Uni Knot (Braid to Leader)
    skills.append({
        "id": "double-uni-knot",
        "slug": "double-uni-knot",
        "category_id": "knots",
        "status": "published",
        "sort_order": 4,
        "title": "Double Uni Knot",
        "summary": "Clean line-to-line knot for joining braided main line to a fluorocarbon or mono leader.",
        "difficulty": "intermediate",
        "best_for": ["Braid to fluorocarbon leader", "Softbaiting & straylining", "Quick re-tying on a boat"],
        "tips": [
            "Wrap the thinner braided line 6–8 times, and the thicker leader 4–5 times.",
            "Pull each knot snug first, wet well, then pull both main lines in opposite directions so the knots slide together.",
        ],
        "media_type": "vector",
        "media_url": None,
        "animation": {
            "viewBox": [320, 200],
            "steps": [
                {"duration": 2.4, "shapes": [
                    p_line([[28, 92], [230, 92]], "line", 3.2),
                    p_line([[292, 108], [90, 108]], "leader", 3.6, animate="draw", delay=0.1, span=0.7),
                    p_label(64, 74, "Braid", "line"),
                    p_label(252, 128, "Leader", "leader"),
                    p_label(160, 148, "Overlap 15 cm", "muted"),
                ]},
                {"duration": 2.8, "shapes": [
                    p_line([[28, 92], [230, 92]], "line", 3.2),
                    p_line([[292, 108], [90, 108]], "leader", 3.6),
                    p_line([[230, 92], [224, 62], [170, 62], [166, 118], [176, 80], [184, 118], [192, 80], [200, 118], [208, 80], [216, 118], [228, 128]], "line", 3.0, under_gap=True, animate="draw", delay=0.1, span=0.85),
                    p_label(198, 46, "Braid Uni: 6–8 turns", "line"),
                ]},
                {"duration": 2.8, "shapes": [
                    p_line([[28, 92], [230, 92]], "line", 3.2),
                    p_line([[292, 108], [90, 108]], "leader", 3.6),
                    p_line([[172, 84], [178, 114], [184, 84], [190, 114], [196, 84], [202, 114]], "line", 3.4, smooth=False),
                    p_line([[90, 108], [96, 138], [146, 138], [148, 82], [140, 120], [132, 82], [124, 120], [116, 82], [108, 120], [96, 74]], "leader", 3.4, under_gap=True, animate="draw", delay=0.15, span=0.8),
                    p_label(122, 54, "Leader Uni: 4–5 turns", "leader"),
                ]},
                {"duration": 2.6, "shapes": [
                    p_line([[28, 100], [160, 100]], "line", 3.4),
                    p_line([[160, 100], [292, 100]], "leader", 3.8),
                    p_line([[138, 90], [144, 110], [150, 90], [156, 110]], "leader", 4.2, smooth=False, animate="pulse", delay=0.1, span=0.8),
                    p_line([[162, 92], [167, 108], [172, 92], [177, 108], [182, 92]], "line", 3.8, smooth=False, animate="pulse", delay=0.1, span=0.8),
                    p_arrow([[114, 72], [58, 72]], "accent", delay=0.2),
                    p_arrow([[206, 72], [262, 72]], "accent", delay=0.2),
                    p_label(160, 52, "Wet, slide knots together & trim", "accent"),
                ]},
            ],
        },
        "steps": [
            {"title": "Overlap braid and leader", "description": "Lay the braid main line and fluorocarbon leader side by side with ~15 cm of overlap.", "media_url": None, "media_type": None},
            {"title": "Tie the braid Uni knot", "description": "Loop the braid tag over both strands and make 6–8 turns inside the loop, then snug it lightly.", "media_url": None, "media_type": None},
            {"title": "Tie the leader Uni knot", "description": "Loop the leader tag the opposite way over both strands and make 4–5 turns inside its loop, then snug.", "media_url": None, "media_type": None},
            {"title": "Slide together and trim", "description": "Wet both knots, pull the main braid and main leader in opposite directions until the knots meet firmly, and trim both tags short.", "media_url": None, "media_type": None},
        ],
        "translations": {
            "zh-Hans": {
                "title": "双单结（Double Uni）",
                "summary": "连接 PE 编织主线与碳氟或尼龙前导线的经典线对线钓结，在船上也能快速打好。",
                "best_for": ["编织线接碳氟前导线", "软饵与飘钓", "船上快速重绑"],
                "tips": [
                    "较细的编织线绕 6–8 圈，较粗的前导线绕 4–5 圈。",
                    "先分别把两个单结轻轻收紧并充分打湿，再往相反方向拉主线与前导线让两结靠紧。",
                ],
                "steps": [
                    {"title": "重叠主线与前导线", "description": "将 PE 主线与碳氟前导线平行叠放约 15 厘米。"},
                    {"title": "编织线打单结", "description": "用编织线头包住双线，在圈内缠绕 6–8 圈后轻轻收紧。"},
                    {"title": "前导线反向打单结", "description": "用前导线头反方向包住双线，在圈内缠绕 4–5 圈后收紧。"},
                    {"title": "滑靠并修剪线头", "description": "充分打湿后向两侧拉紧主线与前导线使两结紧贴，修剪掉多余线头。"},
                ],
                "labels": {
                    "Braid": "编织线",
                    "Leader": "前导线",
                    "Overlap 15 cm": "重叠 15 厘米",
                    "Braid Uni: 6–8 turns": "编织线单结：6–8 圈",
                    "Leader Uni: 4–5 turns": "前导线单结：4–5 圈",
                    "Wet, slide knots together & trim": "打湿对拉靠紧并修剪",
                },
            },
            "zh-Hant": {
                "title": "雙單結（Double Uni）",
                "summary": "連接 PE 編織主線與碳氟或尼龍前導線的經典線對線釣結，在船上也能快速打好。",
                "best_for": ["編織線接碳氟前導線", "軟餌與飄釣", "船上快速重綁"],
                "tips": [
                    "較細的編織線繞 6–8 圈，較粗的前導線繞 4–5 圈。",
                    "先分別把兩個單結輕輕收緊並充分沾濕，再往相反方向拉主線與前導線讓兩結靠緊。",
                ],
                "steps": [
                    {"title": "重疊主線與前導線", "description": "將 PE 主線與碳氟前導線平行疊放約 15 厘米。"},
                    {"title": "編織線打單結", "description": "用編織線頭包住雙線，在圈內纏繞 6–8 圈後輕輕收緊。"},
                    {"title": "前導線反向打單結", "description": "用前導線頭反方向包住雙線，在圈內纏繞 4–5 圈後收緊。"},
                    {"title": "滑靠並修剪線頭", "description": "充分沾濕後向兩側拉緊主線與前導線使兩結緊貼，修剪掉多餘線頭。"},
                ],
                "labels": {
                    "Braid": "編織線",
                    "Leader": "前導線",
                    "Overlap 15 cm": "重疊 15 厘米",
                    "Braid Uni: 6–8 turns": "編織線單結：6–8 圈",
                    "Leader Uni: 4–5 turns": "前導線單結：4–5 圈",
                    "Wet, slide knots together & trim": "沾濕對拉靠緊並修剪",
                },
            },
            "ko": {
                "title": "더블 유니 매듭",
                "summary": "합사 원줄과 카본/모노 쇼크리더를 깔끔하게 연결할 때 배 위에서도 빠르게 묶을 수 있는 매듭입니다.",
                "best_for": ["합사와 카본 목줄 연결", "소프트베이트 및 스트레이라인", "선상 빠른 채비 교체"],
                "tips": [
                    "가는 합사는 6~8회, 굵은 쇼크리더는 4~5회 감으세요.",
                    "각 매듭을 먼저 가볍게 조인 뒤 충분히 적시고, 양쪽 원줄을 반대 방향으로 당겨 맞물리게 하세요.",
                ],
                "steps": [
                    {"title": "합사와 목줄 겹치기", "description": "합사 원줄과 쇼크리더를 약 15cm 정도 나란히 겹칩니다."},
                    {"title": "합사 유니 매듭", "description": "합사 끝으로 두 줄을 감싸 고리 안에 6~8회 감은 뒤 가볍게 조입니다."},
                    {"title": "목줄 유니 매듭", "description": "목줄 끝으로 반대 방향에서 두 줄을 감싸 4~5회 감은 뒤 조입니다."},
                    {"title": "맞대어 조이고 정리", "description": "두 매듭을 적신 뒤 양쪽 본선을 당겨 서로 밀착시키고 자투리를 자릅니다."},
                ],
                "labels": {
                    "Braid": "합사",
                    "Leader": "목줄",
                    "Overlap 15 cm": "15cm 겹치기",
                    "Braid Uni: 6–8 turns": "합사 유니: 6~8회",
                    "Leader Uni: 4–5 turns": "목줄 유니: 4~5회",
                    "Wet, slide knots together & trim": "적셔 맞대어 조이고 자르기",
                },
            },
            "hi": {
                "title": "डबल यूनी नॉट",
                "summary": "ब्रेड मुख्य लाइन को फ्लोरोकार्बन या मोनो लीडर से जोड़ने की साफ़ और भरोसेमंद लाइन-टू-लाइन गाँठ।",
                "best_for": ["ब्रेड से फ्लोरोकार्बन लीडर", "सॉफ्टबेटिंग व स्ट्रेलाइनिंग", "नाव पर जल्दी दोबारा बाँधना"],
                "tips": [
                    "पतली ब्रेड लाइन पर 6–8 और मोटे लीडर पर 4–5 लपेटे लें।",
                    "पहले दोनों गाँठों को हल्का कसें, अच्छी तरह गीला करें, फिर दोनों मुख्य लाइनों को विपरीत दिशा में खींचें।",
                ],
                "steps": [
                    {"title": "ब्रेड और लीडर साथ रखें", "description": "ब्रेड मुख्य लाइन और फ्लोरोकार्बन लीडर को लगभग 15 सेमी तक एक-दूसरे के साथ रखें।"},
                    {"title": "ब्रेड की यूनी गाँठ बाँधें", "description": "ब्रेड के सिरे से दोनों लाइनों पर 6–8 लपेटे लेकर यूनी गाँठ बनाएँ और हल्का कसें।"},
                    {"title": "लीडर की यूनी गाँठ बाँधें", "description": "लीडर के सिरे से विपरीत दिशा में 4–5 लपेटे लेकर दूसरी यूनी गाँठ बाँधें।"},
                    {"title": "दोनों गाँठें सटाकर काटें", "description": "दोनों को गीला करें, मुख्य ब्रेड और लीडर विपरीत खींचकर गाँठें मिलाएँ और सिरे काटें।"},
                ],
                "labels": {
                    "Braid": "ब्रेड",
                    "Leader": "लीडर",
                    "Overlap 15 cm": "15 सेमी ओवरलैप",
                    "Braid Uni: 6–8 turns": "ब्रेड यूनी: 6–8 लपेटे",
                    "Leader Uni: 4–5 turns": "लीडर यूनी: 4–5 लपेटे",
                    "Wet, slide knots together & trim": "गीला कर सटाएँ व काटें",
                },
            },
        },
    })

    # 6. Dropper Loop
    skills.append({
        "id": "dropper-loop",
        "slug": "dropper-loop",
        "category_id": "knots",
        "status": "published",
        "sort_order": 5,
        "title": "Dropper Loop",
        "summary": "Forms a perpendicular side loop mid-line for NZ ledger (paternoster) rigs and surfcasting traces.",
        "difficulty": "intermediate",
        "best_for": ["Ledger / paternoster rigs", "Surfcasting traces", "Attaching dropper hooks"],
        "tips": [
            "Keep the loop standing out stiffly from the backbone so hooks tangle less.",
            "Pull evenly from both ends of the main trace while holding the loop open with your teeth or thumb.",
        ],
        "media_type": "vector",
        "media_url": None,
        "animation": {
            "viewBox": [320, 200],
            "steps": [
                {"duration": 2.4, "shapes": [
                    p_line([[28, 128], [136, 128], [148, 72], [172, 72], [184, 128], [292, 128]], "line", 3.6, animate="draw", delay=0.1, span=0.8),
                    p_label(160, 52, "Form a large loop in the trace", "accent"),
                ]},
                {"duration": 2.8, "shapes": [
                    p_line([[28, 128], [130, 128]], "line", 3.5),
                    p_line([[190, 128], [292, 128]], "line", 3.5),
                    p_line([[130, 128], [150, 114], [136, 98], [164, 114], [146, 98], [178, 114], [162, 98], [190, 114], [190, 128]], "tag", 3.4, under_gap=True, animate="draw", delay=0.15, span=0.8),
                    p_label(160, 56, "Twist loop 5–6 times, hold centre gap", "accent"),
                ]},
                {"duration": 2.8, "shapes": [
                    p_line([[28, 128], [126, 128], [146, 110], [174, 110], [194, 128], [292, 128]], "line", 3.4),
                    p_line([[148, 110], [156, 70], [170, 70], [162, 110]], "tag", 3.4, under_gap=True, animate="draw", delay=0.15, span=0.75),
                    p_arrow([[160, 126], [160, 52]], "accent", delay=0.4),
                    p_label(226, 76, "Pull opposite side through gap", "tag"),
                ]},
                {"duration": 2.4, "shapes": [
                    p_line([[28, 128], [292, 128]], "line", 3.6),
                    p_line([[148, 124], [154, 134], [160, 124], [166, 134], [172, 124]], "tag", 4.0, smooth=False),
                    p_line([[160, 124], [140, 62], [160, 44], [180, 62], [160, 124]], "line", 3.4, animate="pulse", delay=0.1, span=0.8),
                    p_arrow([[88, 146], [42, 146]], "accent", delay=0.2),
                    p_arrow([[232, 146], [278, 146]], "accent", delay=0.2),
                    p_label(160, 168, "Pull both main ends evenly while holding loop", "accent"),
                ]},
            ],
        },
        "steps": [
            {"title": "Form a loop mid-line", "description": "Fold a loop in the middle of your trace where you want the side dropper to sit.", "media_url": None, "media_type": None},
            {"title": "Twist 5 to 6 times", "description": "Pinch the base and twist the loop around the standing line 5–6 times, keeping a gap in the middle of the twists.", "media_url": None, "media_type": None},
            {"title": "Pull loop through the centre", "description": "Push the opposite side of the loop through the centre gap you held open.", "media_url": None, "media_type": None},
            {"title": "Wet and cinch evenly", "description": "Hold the loop open, wet the wraps, and pull both ends of the trace evenly until the knot locks upright.", "media_url": None, "media_type": None},
        ],
        "translations": {
            "zh-Hans": {
                "title": "八字串钩环结（Dropper Loop）",
                "summary": "在主子线中段打出垂直支线环，常用于新西兰串钩钓组与滩钓子线。",
                "best_for": ["串钩（Ledger / Paternoster）", "远投滩钓钓组", "挂接支线鱼钩"],
                "tips": [
                    "支线环垂直挺立时最不容易与主干缠绕。",
                    "拉紧时用手或牙齿轻拉住线圈，同时向两端均匀拉紧主干。",
                ],
                "steps": [
                    {"title": "在子线中段绕圈", "description": "在需要留支线的位置折出一个大线圈。"},
                    {"title": "拧转 5 至 6 圈", "description": "捏住底部将线圈绕主干拧转 5–6 圈，并在绞缠中间留出开口。"},
                    {"title": "将对侧线圈穿出开口", "description": "把线圈的另一侧从中间留出的开口穿出来。"},
                    {"title": "打湿均匀拉紧", "description": "保持线圈张开，打湿后同时向两侧均匀拉紧主干使支线环挺立锁紧。"},
                ],
                "labels": {
                    "Form a large loop in the trace": "在子线中段绕出大圈",
                    "Twist loop 5–6 times, hold centre gap": "拧转 5–6 圈并留中孔",
                    "Pull opposite side through gap": "将对侧线圈穿出中孔",
                    "Pull both main ends evenly while holding loop": "拉住线圈并向两端均匀拉紧",
                },
            },
            "zh-Hant": {
                "title": "八字串鉤環結（Dropper Loop）",
                "summary": "在主子線中段打出垂直支線環，常用於紐西蘭串鉤釣組與灘釣子線。",
                "best_for": ["串鉤（Ledger / Paternoster）", "遠投灘釣釣組", "掛接支線魚鉤"],
                "tips": [
                    "支線環垂直挺立時最不容易與主幹纏繞。",
                    "拉緊時用手或牙齒輕拉住線圈，同時向兩端均勻拉緊主幹。",
                ],
                "steps": [
                    {"title": "在子線中段繞圈", "description": "在需要留支線的位置折出一個大線圈。"},
                    {"title": "擰轉 5 至 6 圈", "description": "捏住底部將線圈繞主幹擰轉 5–6 圈，並在絞纏中間留出開口。"},
                    {"title": "將對側線圈穿出開口", "description": "把線圈的另一側從中間留出的開口穿出來。"},
                    {"title": "沾濕均勻拉緊", "description": "保持線圈張開，沾濕後同時向兩側均勻拉緊主幹使支線環挺立鎖緊。"},
                ],
                "labels": {
                    "Form a large loop in the trace": "在子線中段繞出大圈",
                    "Twist loop 5–6 times, hold centre gap": "擰轉 5–6 圈並留中孔",
                    "Pull opposite side through gap": "將對側線圈穿出中孔",
                    "Pull both main ends evenly while holding loop": "拉住線圈並向兩端均勻拉緊",
                },
            },
            "ko": {
                "title": "드로퍼 루프 매듭",
                "summary": "라인 중간에 수직 가지 고리를 만들어 뉴질랜드 레저(다단) 채비나 원투 채비에 바늘을 달 때 씁니다.",
                "best_for": ["레저 / 파테르노스터 채비", "서프캐스팅 채비", "가지바늘 연결"],
                "tips": [
                    "고리가 기둥줄에서 꼿꼿이 서야 엉킴이 적습니다.",
                    "고리를 잡은 상태에서 양쪽 기둥줄을 고르게 당겨야 고리가 찌그러지지 않습니다.",
                ],
                "steps": [
                    {"title": "중간에 큰 고리 만들기", "description": "가지바늘을 달 위치에서 목줄을 접어 큰 원을 만듭니다."},
                    {"title": "5~6회 꼬아 틈 유지", "description": "고리 밑동을 잡고 5~6번 꼬면서 꼬임 가운데에 구멍을 남겨둡니다."},
                    {"title": "반대쪽 고리 통과", "description": "벌려 둔 가운데 구멍으로 반대쪽 고리 부분을 밀어 넣습니다."},
                    {"title": "적셔서 양쪽 고르게 당기기", "description": "고리를 유지한 채 적시고, 양쪽 끝줄을 고르게 당겨 수직으로 고정합니다."},
                ],
                "labels": {
                    "Form a large loop in the trace": "중간에 큰 고리 만들기",
                    "Twist loop 5–6 times, hold centre gap": "5~6회 꼬아 가운데 틈 유지",
                    "Pull opposite side through gap": "반대쪽 고리를 틈으로 빼기",
                    "Pull both main ends evenly while holding loop": "고리 잡고 양쪽 균일하게 당기기",
                },
            },
            "hi": {
                "title": "ड्रॉपर लूप",
                "summary": "लाइन के बीच में सीधा खड़ा साइड लूप बनाता है—NZ लेजर (पैटरनोस्टर) रिग और सर्फकास्टिंग ट्रेस के लिए।",
                "best_for": ["लेजर / पैटरनोस्टर रिग", "सर्फकास्टिंग ट्रेस", "ड्रॉपर हुक लगाने के लिए"],
                "tips": [
                    "लूप मुख्य लाइन से सीधा खड़ा रहे तो हुक कम उलझते हैं।",
                    "लूप को अँगूठे या दाँत से पकड़कर मुख्य ट्रेस के दोनों सिरों को बराबर खींचें।",
                ],
                "steps": [
                    {"title": "बीच में लूप बनाएँ", "description": "जहाँ साइड ड्रॉपर चाहिए वहाँ ट्रेस के बीच में एक बड़ा लूप मोड़ें।"},
                    {"title": "5 से 6 बार मरोड़ें", "description": "निचला हिस्सा पकड़कर लूप को 5–6 बार मरोड़ें और बीच में थोड़ा छेद खुला रखें।"},
                    {"title": "विपरीत सिरा बीच से निकालें", "description": "लूप के विपरीत हिस्से को बीच के खुले छेद से बाहर खींचें।"},
                    {"title": "गीला कर बराबर कसें", "description": "लूप पकड़कर गाँठ गीली करें और दोनों मुख्य सिरों को बराबर खींचकर सीधा लॉक करें।"},
                ],
                "labels": {
                    "Form a large loop in the trace": "ट्रेस के बीच बड़ा लूप बनाएँ",
                    "Twist loop 5–6 times, hold centre gap": "5–6 बार मरोड़ें, बीच में जगह रखें",
                    "Pull opposite side through gap": "दूसरा हिस्सा बीच से निकालें",
                    "Pull both main ends evenly while holding loop": "लूप पकड़कर दोनों सिरे बराबर कसें",
                },
            },
        },
    })

    # 7. Strayline Rig (NZ Rigs)
    skills.append({
        "id": "strayline-rig",
        "slug": "strayline-rig",
        "category_id": "rigs",
        "status": "published",
        "sort_order": 0,
        "title": "Strayline Rig",
        "summary": "New Zealand's go-to snapper rig—minimal weight lets a whole bait drift naturally down a berley trail.",
        "difficulty": "beginner",
        "best_for": ["Snapper & kahawai", "Shallow reefs & kelp edges", "Anchor & berley fishing"],
        "tips": [
            "Match sinker weight to the current—use zero or tiny 1/8 oz ball sinkers in calm shallow water.",
            "Keep the hook points clear and proud of the bait so they set cleanly.",
            "Feed line out in freespool when a snapper picks up the bait, then engage drag smoothly.",
        ],
        "media_type": "vector",
        "media_url": None,
        "animation": {
            "viewBox": [320, 200],
            "steps": [
                {"duration": 2.4, "shapes": [
                    p_line([[24, 100], [116, 100]], "line", 3.4),
                    p_line([[138, 100], [286, 100]], "leader", 3.8, animate="draw", delay=0.1, span=0.7),
                    *p_swivel(126, 100),
                    p_label(70, 78, "Main line", "line"),
                    p_label(218, 78, "1.5–2 m fluorocarbon trace", "leader"),
                ]},
                {"duration": 2.6, "shapes": [
                    p_line([[24, 100], [116, 100]], "line", 3.4),
                    p_line([[138, 100], [286, 100]], "leader", 3.8),
                    *p_swivel(126, 100),
                    *p_sinker_ball(158, 100, 10),
                    p_arrow([[178, 74], [146, 86]], "accent", delay=0.25),
                    p_label(184, 62, "Light running ball sinker (optional)", "accent"),
                ]},
                {"duration": 2.6, "shapes": [
                    p_line([[24, 100], [116, 100]], "line", 3.4),
                    p_line([[138, 100], [250, 100]], "leader", 3.8),
                    *p_swivel(126, 100),
                    *p_sinker_ball(148, 100, 9),
                    p_hook(212, 108, 0.85),
                    p_hook(262, 108, 0.95),
                    p_label(238, 74, "Sliding keeper + bottom hook", "tag"),
                ]},
                {"duration": 2.6, "shapes": [
                    p_line([[24, 88], [108, 88]], "line", 3.2),
                    *p_swivel(118, 88),
                    p_line([[128, 88], [186, 98], [244, 114]], "leader", 3.5),
                    *p_sinker_ball(138, 90, 8),
                    p_fish(246, 116, 0.65, flip=False, color="muted"),
                    p_hook(228, 114, 0.72),
                    p_hook(262, 120, 0.78),
                    p_arrow([[248, 148], [268, 174]], "accent", delay=0.25),
                    p_label(186, 162, "Drifts naturally in berley", "accent"),
                ]},
            ],
        },
        "steps": [
            {"title": "Tie swivel & 1.5–2 m trace", "description": "Join your main line to a 30–40 lb fluorocarbon trace via a small barrel swivel.", "media_url": None, "media_type": None},
            {"title": "Add a light ball sinker", "description": "Slide a small running ball sinker (1/8–1/2 oz, or none in shallow calm water) onto the trace or above the swivel.", "media_url": None, "media_type": None},
            {"title": "Rig twin strayline hooks", "description": "Snell a 6/0–8/0 bottom hook and slide a 5/0–6/0 keeper hook above it to fit whole pilchard or squid.", "media_url": None, "media_type": None},
            {"title": "Cast down the berley trail", "description": "Pinch the bait neatly so it doesn't spin, cast behind the boat, and let it sink naturally in freespool.", "media_url": None, "media_type": None},
        ],
        "translations": {
            "zh-Hans": {
                "title": "飘钓钓组（Strayline）",
                "summary": "新西兰钓真鲷（Snapper）的王牌钓组——极轻配重让整条饵鱼顺着窝料区自然飘落。",
                "best_for": ["真鲷与新西兰鲹", "浅礁与海藻区边缘", "锚泊打窝作钓"],
                "tips": [
                    "铅坠随水流调整，平缓浅水可直接不用铅坠或只用极轻的 1/8 盎司通心球铅。",
                    "双钩钩尖务必清晰露在饵外，才能在扬竿时顺利刺鱼。",
                    "真鲷咬饵拉线时先放开泄力出线数秒，再稳步压紧收线刺鱼。",
                ],
                "steps": [
                    {"title": "绑八字环与 1.5–2 米前导", "description": "用小号八字环将主线连接 30–40 磅碳氟前导线。"},
                    {"title": "加轻型通心球铅", "description": "在前导线或八字环上方穿入轻型通心圆铅（水流极缓的浅区可不加铅）。"},
                    {"title": "绑双钩子线", "description": "底钩用 6/0–8/0 绑好，上方滑动配一颗 5/0–6/0 定位钩固定整条沙丁鱼或鱿鱼。"},
                    {"title": "顺着窝料区自然抛投飘落", "description": "挂饵保持平整不打转，抛入船尾窝料流中开轮让鱼饵自然下沉。"},
                ],
                "labels": {
                    "Main line": "主线",
                    "1.5–2 m fluorocarbon trace": "1.5–2 米碳氟前导",
                    "Light running ball sinker (optional)": "轻型通心圆铅（可选）",
                    "Sliding keeper + bottom hook": "滑动定位钩 + 底钩",
                    "Drifts naturally in berley": "顺窝料流自然下沉",
                },
            },
            "zh-Hant": {
                "title": "飄釣釣組（Strayline）",
                "summary": "紐西蘭釣真鯛（Snapper）的王牌釣組——極輕配重讓整條餌魚順著窩料區自然飄落。",
                "best_for": ["真鯛與紐西蘭鰺", "淺礁與海藻區邊緣", "錨泊打窩作釣"],
                "tips": [
                    "鉛墜隨水流調整，平緩淺水可直接不用鉛墜或只用極輕的 1/8 盎司通心球鉛。",
                    "雙鉤鉤尖務必清晰露在餌外，才能在揚竿時順利刺魚。",
                    "真鯛咬餌拉線時先放開洩力出線數秒，再穩步壓緊收線刺魚。",
                ],
                "steps": [
                    {"title": "綁轉環與 1.5–2 米前導", "description": "用小號轉環將主線連接 30–40 磅碳氟前導線。"},
                    {"title": "加輕型通心球鉛", "description": "在前導線或轉環上方穿入輕型通心圓鉛（水流極緩的淺區可不加鉛）。"},
                    {"title": "綁雙鉤子線", "description": "底鉤用 6/0–8/0 綁好，上方滑動配一顆 5/0–6/0 定位鉤固定整條沙丁魚或魷魚。"},
                    {"title": "順著窩料區自然拋投飄落", "description": "掛餌保持平整不打轉，拋入船尾窩料流中開輪讓魚餌自然下沉。"},
                ],
                "labels": {
                    "Main line": "主線",
                    "1.5–2 m fluorocarbon trace": "1.5–2 米碳氟前導",
                    "Light running ball sinker (optional)": "輕型通心圓鉛（選配）",
                    "Sliding keeper + bottom hook": "滑動定位鉤 + 底鉤",
                    "Drifts naturally in berley": "順窩料流自然下沉",
                },
            },
            "ko": {
                "title": "스트레이라인 채비",
                "summary": "뉴질랜드 스내퍼 낚시의 정석 채비로, 최소한의 무게로 미끼가 밑밥 띠를 따라 자연스럽게 가라앉게 합니다.",
                "best_for": ["스내퍼 및 카와이", "얕은 여밭과 해조류 가장자리", "정박 밑밥 낚시"],
                "tips": [
                    "조류에 맞춰 봉돌 무게를 고르세요. 잔잔한 얕은 곳은 무봉돌이나 아주 가벼운 구슬 봉돌이 좋습니다.",
                    "바늘 끝이 미끼 밖으로 확실히 드러나야 챔질이 잘 됩니다.",
                    "스내퍼가 미끼를 물고 갈 때는 프리스풀로 몇 초간 줄을 풀어준 뒤 부드럽게 드랙을 잠그세요.",
                ],
                "steps": [
                    {"title": "도래와 1.5~2m 목줄 연결", "description": "원줄에 작은 도래를 달고 30~40lb 카본 목줄을 연결합니다."},
                    {"title": "가벼운 구슬 봉돌 추가", "description": "목줄이나 도래 위쪽에 가벼운 유동 구슬 봉돌을 끼웁니다(잔잔한 얕은 곳은 생략 가능)."},
                    {"title": "쌍바늘 채비 묶기", "description": "아래쪽에 6/0~8/0 바늘을 묶고 위쪽에 5/0~6/0 유동 바늘을 달아 정어리·오징어를 끼웁니다."},
                    {"title": "밑밥 띠를 따라 흘리기", "description": "미끼가 돌지 않게 꿰어 배 뒤쪽 밑밥 띠로 던진 뒤 자연스럽게 가라앉힙니다."},
                ],
                "labels": {
                    "Main line": "원줄",
                    "1.5–2 m fluorocarbon trace": "1.5~2m 카본 목줄",
                    "Light running ball sinker (optional)": "가벼운 유동 구슬 봉돌(선택)",
                    "Sliding keeper + bottom hook": "유동 바늘 + 메인 바늘",
                    "Drifts naturally in berley": "밑밥 따라 자연 침강",
                },
            },
            "hi": {
                "title": "स्ट्रेलाइन रिग",
                "summary": "स्नैपर के लिए न्यूज़ीलैंड की पसंदीदा रिग—बेहद हल्का वज़न पूरे चारे को बर्ले धारा में स्वाभाविक तैरते नीचे जाने देता है।",
                "best_for": ["स्नैपर व काहावाई", "उथली चट्टानें और केल्प किनारे", "एंकर व बर्ले फिशिंग"],
                "tips": [
                    "धारा के अनुसार सिंकर चुनें—शांत उथले पानी में बिना सिंकर या बहुत हल्का 1/8 औंस बॉल सिंकर लगाएँ।",
                    "हुक की नोक चारे से साफ़ बाहर रखें ताकि हुक आसानी से लगे।",
                    "जब स्नैपर चारा उठाए तो फ्रीस्पूल में थोड़ी लाइन जाने दें, फिर आराम से ड्रैग लगाएँ।",
                ],
                "steps": [
                    {"title": "स्विवेल व 1.5–2 मी ट्रेस बाँधें", "description": "मुख्य लाइन को छोटे बैरल स्विवेल के ज़रिए 30–40 lb फ्लोरोकार्बन ट्रेस से जोड़ें।"},
                    {"title": "हल्का बॉल सिंकर डालें", "description": "ट्रेस पर या स्विवेल के ऊपर हल्का रनिंग बॉल सिंकर डालें (शांत उथले पानी में छोड़ सकते हैं)।"},
                    {"title": "जुड़वाँ हुक लगाएँ", "description": "नीचे 6/0–8/0 हुक स्नेल करें और ऊपर 5/0–6/0 खिसकने वाला कीपर हुक रखें।"},
                    {"title": "बर्ले धारा में फेंकें", "description": "चारा सीधा लगाएँ ताकि घूमे नहीं, नाव के पीछे फेंकें और फ्रीस्पूल में धीरे डूबने दें।"},
                ],
                "labels": {
                    "Main line": "मुख्य लाइन",
                    "1.5–2 m fluorocarbon trace": "1.5–2 मी फ्लोरोकार्बन ट्रेस",
                    "Light running ball sinker (optional)": "हल्का रनिंग सिंकर (वैकल्पिक)",
                    "Sliding keeper + bottom hook": "कीपर हुक + निचला हुक",
                    "Drifts naturally in berley": "बर्ले में स्वाभाविक डूबता है",
                },
            },
        },
    })

    # 8. Ledger / Paternoster Rig
    skills.append({
        "id": "ledger-rig",
        "slug": "ledger-rig",
        "category_id": "rigs",
        "status": "published",
        "sort_order": 1,
        "title": "Ledger / Paternoster Rig",
        "summary": "Twin-dropper bottom rig that holds baits cleanly off the seabed for snapper, tarakihi, gurnard, and blue cod.",
        "difficulty": "beginner",
        "best_for": ["Snapper, tarakihi & gurnard", "Blue cod & deep drift fishing", "Sandy or gravelly seabed"],
        "tips": [
            "Keep dropper loops short enough (~10 cm) that the two hooks cannot reach each other.",
            "Pair with recurve/circle hooks—let the fish load the rod tip rather than striking hard.",
        ],
        "media_type": "vector",
        "media_url": None,
        "animation": {
            "viewBox": [320, 200],
            "steps": [
                {"duration": 2.4, "shapes": [
                    p_line([[160, 18], [160, 42]], "line", 3.2),
                    *p_swivel(160, 48),
                    p_line([[160, 56], [160, 174]], "leader", 3.6, animate="draw", delay=0.1, span=0.8),
                    p_label(226, 48, "Top swivel", "metal"),
                    p_label(232, 114, "50–60 lb backbone", "leader"),
                ]},
                {"duration": 2.6, "shapes": [
                    p_line([[160, 18], [160, 42]], "line", 3.2),
                    *p_swivel(160, 48),
                    p_line([[160, 56], [160, 174]], "leader", 3.6),
                    p_line([[160, 82], [218, 76], [226, 84], [218, 90], [160, 86]], "leader", 3.2, animate="draw", delay=0.1, span=0.7),
                    p_line([[160, 132], [218, 126], [226, 134], [218, 140], [160, 136]], "leader", 3.2, animate="draw", delay=0.3, span=0.65),
                    p_label(88, 84, "Upper dropper loop", "accent"),
                    p_label(88, 134, "Lower dropper loop", "accent"),
                ]},
                {"duration": 2.6, "shapes": [
                    p_line([[160, 18], [160, 42]], "line", 3.2),
                    *p_swivel(160, 48),
                    p_line([[160, 56], [160, 174]], "leader", 3.6),
                    p_line([[160, 82], [218, 76], [226, 84], [218, 90], [160, 86]], "leader", 3.2),
                    p_line([[160, 132], [218, 126], [226, 134], [218, 140], [160, 136]], "leader", 3.2),
                    p_hook(246, 94, 0.72, circle=True, color="metal"),
                    p_hook(246, 144, 0.72, circle=True, color="metal"),
                    p_label(268, 114, "Circle hooks", "tag"),
                ]},
                {"duration": 2.5, "shapes": [
                    p_line([[160, 18], [160, 42]], "line", 3.2),
                    *p_swivel(160, 48),
                    p_line([[160, 56], [160, 168]], "leader", 3.6),
                    p_line([[160, 82], [218, 76], [226, 84], [218, 90], [160, 86]], "leader", 3.0),
                    p_line([[160, 132], [218, 126], [226, 134], [218, 140], [160, 136]], "leader", 3.0),
                    p_hook(246, 94, 0.72, circle=True, color="metal"),
                    p_hook(246, 144, 0.72, circle=True, color="metal"),
                    p_line([[152, 168], [168, 168], [174, 188], [146, 188]], "metal", 2.8, smooth=False, closed=True, fill=True, opacity=0.35, animate="fade", delay=0.15, span=0.6),
                    p_line([[40, 192], [280, 192]], "muted", 2.0, dashed=True),
                    p_label(88, 178, "Bottom sinker", "metal"),
                ]},
            ],
        },
        "steps": [
            {"title": "Cut 1 m heavy backbone", "description": "Tie a 1 m length of 50–60 lb mono to a top swivel for stiffness and abrasion resistance.", "media_url": None, "media_type": None},
            {"title": "Tie two dropper loops", "description": "Tie two ~10 cm Dropper Loops spaced 30–35 cm apart so the baits stay well separated.", "media_url": None, "media_type": None},
            {"title": "Loop on circle hooks", "description": "Pass each dropper loop through a 4/0–6/0 circle hook eye and loop back over the hook.", "media_url": None, "media_type": None},
            {"title": "Attach sinker at the bottom", "description": "Tie a sinker loop or clip at the bottom for a pyramid or tear-drop sinker heavy enough to hold the seabed.", "media_url": None, "media_type": None},
        ],
        "translations": {
            "zh-Hans": {
                "title": "底钓双串钩组（Ledger / Paternoster）",
                "summary": "两枚支线钩将鱼饵稳稳悬离海底，最适合船钓真鲷、芋头鱼（Tarakihi）、角鱼与蓝鳕。",
                "best_for": ["真鲷、芋头鱼与角鱼", "蓝鳕与深水漂流钓", "沙底或碎石海底"],
                "tips": [
                    "支线环控制在 10 厘米左右，确保两枚鱼钩互不触碰打结。",
                    "搭配圆头钩（Circle Hook）使用时不要猛抽扬竿，等鱼把竿尖拉弯再收线。",
                ],
                "steps": [
                    {"title": "准备 1 米粗主干子线", "description": "剪取约 1 米长的 50–60 磅尼龙线绑在顶部八字环上，硬挺防磨不易缠线。"},
                    {"title": "打出两个支线环", "description": "间隔 30–35 厘米打两个约 10 厘米的八字串钩环，让上下两饵保持距离。"},
                    {"title": "挂上圆头鱼钩", "description": "将每个支线环穿过 4/0–6/0 圆头钩钩眼后反套过钩身即可固定。"},
                    {"title": "底部挂铅坠", "description": "子线最底端打圈或接别针，挂上能稳住海底的三角铅或水滴铅。"},
                ],
                "labels": {
                    "Top swivel": "顶部八字环",
                    "50–60 lb backbone": "50–60 磅主干子线",
                    "Upper dropper loop": "上支线环",
                    "Lower dropper loop": "下支线环",
                    "Circle hooks": "圆头钩",
                    "Bottom sinker": "底部铅坠",
                },
            },
            "zh-Hant": {
                "title": "底釣雙串鉤組（Ledger / Paternoster）",
                "summary": "兩枚支線鉤將魚餌穩穩懸離海底，最適合船釣真鯛、芋頭魚（Tarakihi）、角魚與藍鱈。",
                "best_for": ["真鯛、芋頭魚與角魚", "藍鱈與深水漂流釣", "沙底或碎石海底"],
                "tips": [
                    "支線環控制在 10 厘米左右，確保兩枚魚鉤互不觸碰打結。",
                    "搭配圓頭鉤（Circle Hook）使用時不要猛抽揚竿，等魚把竿尖拉彎再收線。",
                ],
                "steps": [
                    {"title": "準備 1 米粗主幹子線", "description": "剪取約 1 米長的 50–60 磅尼龍線綁在頂部轉環上，硬挺防磨不易纏線。"},
                    {"title": "打出兩個支線環", "description": "間隔 30–35 厘米打兩個約 10 厘米的八字串鉤環，讓上下兩餌保持距離。"},
                    {"title": "掛上圓頭魚鉤", "description": "將每個支線環穿過 4/0–6/0 圓頭鉤鉤眼後反套過鉤身即可固定。"},
                    {"title": "底部掛鉛墜", "description": "子線最底端打圈或接別針，掛上能穩住海底的三角鉛或水滴鉛。"},
                ],
                "labels": {
                    "Top swivel": "頂部轉環",
                    "50–60 lb backbone": "50–60 磅主幹子線",
                    "Upper dropper loop": "上支線環",
                    "Lower dropper loop": "下支線環",
                    "Circle hooks": "圓頭鉤",
                    "Bottom sinker": "底部鉛墜",
                },
            },
            "ko": {
                "title": "레저 / 파테르노스터 채비",
                "summary": "바닥 위 적당한 높이에 두 개의 미끼를 띄워 스내퍼, 타라키히, 거나드, 블루코드를 노리는 대표 바닥 채비입니다.",
                "best_for": ["스내퍼, 타라키히, 거나드", "블루코드 및 깊은 수심 흘림낚시", "모래·자갈 바닥"],
                "tips": [
                    "가지 고리 길이는 약 10cm로 짧게 유지해 두 바늘이 서로 닿지 않게 하세요.",
                    "서클 훅을 쓸 때는 세게 챔질하지 말고 고기가 초릿대를 당길 때 천천히 감아 들이세요.",
                ],
                "steps": [
                    {"title": "1m 굵은 기둥줄 준비", "description": "50~60lb 굵은 모노 목줄 1m를 상단 도래에 묶어 뻣뻣함과 쓸림 내구성을 확보합니다."},
                    {"title": "가지 고리 두 개 묶기", "description": "30~35cm 간격으로 약 10cm 길이의 드로퍼 루프 두 개를 묶습니다."},
                    {"title": "서클 훅 연결", "description": "각 고리를 4/0~6/0 서클 훅 귀에 통과시킨 뒤 바늘 전체에 걸어 고정합니다."},
                    {"title": "맨 아래 봉돌 달기", "description": "맨 아래 고리나 스냅에 바닥 조류를 버틸 수 있는 피라미드/물방울 봉돌을 답니다."},
                ],
                "labels": {
                    "Top swivel": "상단 도래",
                    "50–60 lb backbone": "50~60lb 기둥줄",
                    "Upper dropper loop": "위쪽 가지 고리",
                    "Lower dropper loop": "아래쪽 가지 고리",
                    "Circle hooks": "서클 훅",
                    "Bottom sinker": "하단 봉돌",
                },
            },
            "hi": {
                "title": "लेजर / पैटरनोस्टर रिग",
                "summary": "दो ड्रॉपर वाली बॉटम रिग जो स्नैपर, ताराकिही, गर्नर्ड और ब्लू कॉड के लिए चारे को समुद्र तल से ऊपर रखती है।",
                "best_for": ["स्नैपर, ताराकिही व गर्नर्ड", "ब्लू कॉड व गहरे पानी की ड्रिफ्ट", "रेतीला या कंकड़ीला तल"],
                "tips": [
                    "ड्रॉपर लूप छोटे (~10 सेमी) रखें ताकि दोनों हुक आपस में न उलझें।",
                    "सर्कल हुक के साथ झटके से न खींचें—मछली को रॉड की नोक झुकाने दें, फिर रील करें।",
                ],
                "steps": [
                    {"title": "1 मी मज़बूत मुख्य ट्रेस लें", "description": "कठोरता और घिसाव से बचाव के लिए ऊपरी स्विवेल से 50–60 lb मोनो का 1 मी टुकड़ा बाँधें।"},
                    {"title": "दो ड्रॉपर लूप बनाएँ", "description": "30–35 सेमी के अंतर पर लगभग 10 सेमी के दो ड्रॉपर लूप बाँधें।"},
                    {"title": "सर्कल हुक लूप करें", "description": "प्रत्येक लूप को 4/0–6/0 सर्कल हुक की आई से निकालकर हुक पर चढ़ा दें।"},
                    {"title": "नीचे सिंकर लगाएँ", "description": "सबसे निचले सिरे पर पिरामिड या टियर-ड्रॉप सिंकर के लिए लूप या क्लिप लगाएँ।"},
                ],
                "labels": {
                    "Top swivel": "ऊपरी स्विवेल",
                    "50–60 lb backbone": "50–60 lb बैकबोन",
                    "Upper dropper loop": "ऊपरी ड्रॉपर लूप",
                    "Lower dropper loop": "निचला ड्रॉपर लूप",
                    "Circle hooks": "सर्कल हुक",
                    "Bottom sinker": "निचला सिंकर",
                },
            },
        },
    })

    # 9. Running Sinker Rig
    skills.append({
        "id": "running-sinker-rig",
        "slug": "running-sinker-rig",
        "category_id": "rigs",
        "status": "published",
        "sort_order": 2,
        "title": "Running Sinker Rig",
        "summary": "Free-running sinker above a swivel lets shy fish take bait without feeling lead resistance.",
        "difficulty": "beginner",
        "best_for": ["Kahawai, trevally & snapper", "Wharves, estuaries & sandy bays", "Shy biting fish"],
        "tips": [
            "Slip a small plastic bead between the sinker and the swivel to protect the knot.",
            "Keep trace length between 40 cm and 80 cm—shorter in strong current, longer in calm water.",
        ],
        "media_type": "vector",
        "media_url": None,
        "animation": {
            "viewBox": [320, 200],
            "steps": [
                {"duration": 2.4, "shapes": [
                    p_line([[24, 100], [168, 100]], "line", 3.5),
                    *p_sinker_ball(84, 100, 12),
                    p_circle(122, 100, 4.5, "accent", 2.4, fill=True, opacity=0.45),
                    p_arrow([[62, 74], [108, 74]], "accent", delay=0.2),
                    p_label(86, 58, "Running sinker + bead", "accent"),
                ]},
                {"duration": 2.5, "shapes": [
                    p_line([[24, 100], [156, 100]], "line", 3.5),
                    *p_sinker_ball(84, 100, 12),
                    p_circle(122, 100, 4.5, "accent", 2.4, fill=True, opacity=0.45),
                    *p_swivel(166, 100),
                    p_label(166, 74, "Barrel swivel stops sinker", "metal"),
                ]},
                {"duration": 2.6, "shapes": [
                    p_line([[24, 100], [156, 100]], "line", 3.5),
                    *p_sinker_ball(84, 100, 12),
                    p_circle(122, 100, 4.5, "accent", 2.4, fill=True, opacity=0.45),
                    *p_swivel(166, 100),
                    p_line([[178, 100], [270, 100]], "leader", 3.6, animate="draw", delay=0.15, span=0.7),
                    p_hook(280, 108, 0.85, circle=True, color="metal"),
                    p_label(228, 78, "50–70 cm trace + hook", "leader"),
                ]},
                {"duration": 2.5, "shapes": [
                    p_line([[24, 100], [156, 100]], "line", 3.4),
                    *p_sinker_ball(72, 100, 11),
                    p_circle(144, 100, 4.5, "accent", 2.4, fill=True, opacity=0.45),
                    *p_swivel(166, 100),
                    p_line([[178, 100], [268, 100]], "leader", 3.4),
                    p_hook(278, 108, 0.82, circle=True, color="metal"),
                    p_arrow([[228, 126], [288, 126]], "tag", delay=0.15),
                    p_label(216, 150, "Fish pulls line freely through sinker", "tag"),
                ]},
            ],
        },
        "steps": [
            {"title": "Thread sinker & bead", "description": "Slide a ball or bean sinker onto the main line, followed by a small plastic bead.", "media_url": None, "media_type": None},
            {"title": "Tie the swivel", "description": "Tie a barrel swivel onto the main line with a Uni or Improved Clinch knot.", "media_url": None, "media_type": None},
            {"title": "Add trace & hook", "description": "Tie a 50–70 cm fluorocarbon or mono trace to the other side of the swivel with a single hook.", "media_url": None, "media_type": None},
            {"title": "Let fish take without resistance", "description": "Once cast out, keep minimal line tension so biting fish pull the trace through the resting sinker.", "media_url": None, "media_type": None},
        ],
        "translations": {
            "zh-Hans": {
                "title": "活铅底钓组（Running Sinker）",
                "summary": "通心铅在主线上自由滑动，让警觉的鱼咬饵时感觉不到铅坠阻力。",
                "best_for": ["新西兰鲹、银鲷与真鲷", "码头、河口与沙湾", "吃口轻谨慎的鱼"],
                "tips": [
                    "铅坠和八字环之间穿一颗小挡珠，可保护线结不被铅坠撞伤。",
                    "子线长 40–80 厘米即可——水流急用短一些，静水用长一些。",
                ],
                "steps": [
                    {"title": "穿入活铅与挡珠", "description": "在主线上依次穿入通心圆铅（或豆形铅）和一颗小塑料挡珠。"},
                    {"title": "绑上八字环", "description": "用单结或改良克林奇结在主线末端绑上八字环。"},
                    {"title": "接子线与鱼钩", "description": "在八字环另一端绑 50–70 厘米碳线或尼龙子线及单枚鱼钩。"},
                    {"title": "无阻力出线咬钩", "description": "抛投落底后略放松主线，鱼吃饵时线会顺畅穿过静止的活铅。"},
                ],
                "labels": {
                    "Running sinker + bead": "活铅 + 挡珠",
                    "Barrel swivel stops sinker": "八字环挡住活铅",
                    "50–70 cm trace + hook": "50–70 厘米子线 + 鱼钩",
                    "Fish pulls line freely through sinker": "鱼咬饵时线自由穿过铅坠",
                },
            },
            "zh-Hant": {
                "title": "活鉛底釣組（Running Sinker）",
                "summary": "通心鉛在主線上自由滑動，讓警覺的魚咬餌時感覺不到鉛墜阻力。",
                "best_for": ["紐西蘭鰺、銀鯛與真鯛", "碼頭、河口與沙灣", "吃口輕謹慎的魚"],
                "tips": [
                    "鉛墜和轉環之間穿一顆小擋珠，可保護線結不被鉛墜撞傷。",
                    "子線長 40–80 厘米即可——水流急用短一些，靜水用長一些。",
                ],
                "steps": [
                    {"title": "穿入活鉛與擋珠", "description": "在主線上依序穿入通心圓鉛（或豆形鉛）和一顆小塑膠擋珠。"},
                    {"title": "綁上轉環", "description": "用單結或改良克林奇結在主線末端綁上轉環。"},
                    {"title": "接子線與魚鉤", "description": "在轉環另一端綁 50–70 厘米碳線或尼龍子線及單枚魚鉤。"},
                    {"title": "無阻力出線咬鉤", "description": "拋投落底後略放鬆主線，魚吃餌時線會順暢穿過靜止的活鉛。"},
                ],
                "labels": {
                    "Running sinker + bead": "活鉛 + 擋珠",
                    "Barrel swivel stops sinker": "轉環擋住活鉛",
                    "50–70 cm trace + hook": "50–70 厘米子線 + 魚鉤",
                    "Fish pulls line freely through sinker": "魚咬餌時線自由穿過鉛墜",
                },
            },
            "ko": {
                "title": "유동 봉돌 채비",
                "summary": "도래 위쪽 원줄에서 봉돌이 자유롭게 움직여 예민한 고기가 입질할 때 이물감을 느끼지 않게 합니다.",
                "best_for": ["카와이, 트레발리 및 스내퍼", "선착장, 하구 및 모래만", "예민하게 입질하는 어종"],
                "tips": [
                    "봉돌과 도래 사이에 작은 구슬(비드)을 끼우면 매듭이 손상되는 것을 막아줍니다.",
                    "목줄 길이는 40~80cm가 적당합니다(조류가 세면 짧게, 잔잔하면 길게).",
                ],
                "steps": [
                    {"title": "봉돌과 비드 끼우기", "description": "원줄에 구멍 봉돌을 끼운 뒤 작은 플라스틱 비드를 넣습니다."},
                    {"title": "도래 묶기", "description": "유니 매듭이나 클린치 매듭으로 원줄 끝에 도래를 묶습니다."},
                    {"title": "목줄과 바늘 연결", "description": "도래 반대쪽에 50~70cm 목줄과 바늘 하나를 묶습니다."},
                    {"title": "저항 없이 입질 받기", "description": "캐스팅 후 원줄을 살짝 느슨히 두면 고기가 봉돌 무게를 느끼지 않고 미끼를 가져갑니다."},
                ],
                "labels": {
                    "Running sinker + bead": "유동 봉돌 + 비드",
                    "Barrel swivel stops sinker": "도래가 봉돌을 멈춤",
                    "50–70 cm trace + hook": "50~70cm 목줄 + 바늘",
                    "Fish pulls line freely through sinker": "고기가 봉돌을 통해 줄을 자유롭게 당김",
                },
            },
            "hi": {
                "title": "रनिंग सिंकर रिग",
                "summary": "स्विवेल के ऊपर मुक्त सरकने वाला सिंकर सतर्क मछलियों को बिना वज़न महसूस कराए चारा लेने देता है।",
                "best_for": ["काहावाई, ट्रेवली व स्नैपर", "जेट्टी, मुहाने व रेतीली खाड़ी", "सावधानी से काटने वाली मछली"],
                "tips": [
                    "गाँठ की सुरक्षा के लिए सिंकर और स्विवेल के बीच एक छोटा प्लास्टिक मोती डालें।",
                    "ट्रेस की लंबाई 40–80 सेमी रखें—तेज़ धार में छोटा, शांत पानी में लंबा।",
                ],
                "steps": [
                    {"title": "सिंकर और मोती पिरोएँ", "description": "मुख्य लाइन पर बॉल या बीन सिंकर डालें, फिर एक छोटा प्लास्टिक मोती डालें।"},
                    {"title": "स्विवेल बाँधें", "description": "मुख्य लाइन के सिरे पर यूनी या क्लिंच नॉट से बैरल स्विवेल बाँधें।"},
                    {"title": "ट्रेस व हुक जोड़ें", "description": "स्विवेल के दूसरी तरफ 50–70 सेमी ट्रेस और एक हुक बाँधें।"},
                    {"title": "बिना रुकावट लाइन जाने दें", "description": "फेंकने के बाद हल्का ढीलापन रखें ताकि मछली सिंकर से होकर आसानी से लाइन खींचे।"},
                ],
                "labels": {
                    "Running sinker + bead": "रनिंग सिंकर + मोती",
                    "Barrel swivel stops sinker": "स्विवेल सिंकर को रोकता है",
                    "50–70 cm trace + hook": "50–70 सेमी ट्रेस + हुक",
                    "Fish pulls line freely through sinker": "मछली सिंकर से होकर आज़ादी से लाइन खींचती है",
                },
            },
        },
    })

    # 10. Softbait Setup
    skills.append({
        "id": "softbait-setup",
        "slug": "softbait-setup",
        "category_id": "rigs",
        "status": "published",
        "sort_order": 3,
        "title": "Softbait Setup",
        "summary": "Braid-to-fluorocarbon leader joined to a jighead with a loop knot for active lure fishing.",
        "difficulty": "beginner",
        "best_for": ["Snapper & kahawai", "Drift fishing reefs & sand", "1/4–1 oz jigheads"],
        "tips": [
            "Thread the softbait straight onto the jighead so it doesn't spin or twist your line.",
            "Choose the lightest jighead that still reaches the seabed in the current.",
        ],
        "media_type": "vector",
        "media_url": None,
        "animation": {
            "viewBox": [320, 200],
            "steps": [
                {"duration": 2.4, "shapes": [
                    p_line([[22, 100], [108, 100]], "line", 3.2),
                    p_circle(114, 100, 5.5, "accent", 2.6, fill=True, opacity=0.35),
                    p_line([[120, 100], [218, 100]], "leader", 3.6, animate="draw", delay=0.1, span=0.75),
                    p_label(66, 78, "10–15 lb braid", "line"),
                    p_label(168, 78, "1.5–2 m fluorocarbon", "leader"),
                    p_label(116, 126, "Double Uni / FG", "accent"),
                ]},
                {"duration": 2.5, "shapes": [
                    p_line([[22, 100], [108, 100]], "line", 3.2),
                    p_circle(114, 100, 5.5, "accent", 2.6, fill=True, opacity=0.35),
                    p_line([[120, 100], [216, 100]], "leader", 3.6),
                    p_circle(224, 100, 8.5, "leader", 2.8, animate="pulse", delay=0.15, span=0.7),
                    p_circle(238, 100, 7, "metal", 2.6, fill=True, opacity=0.45),
                    p_hook(248, 108, 0.85, color="metal"),
                    p_label(238, 66, "Loop knot to jighead", "accent"),
                ]},
                {"duration": 2.6, "shapes": [
                    p_line([[22, 100], [216, 100]], "leader", 3.4),
                    p_circle(224, 100, 8.5, "leader", 2.6),
                    p_circle(238, 100, 7, "metal", 2.6, fill=True, opacity=0.45),
                    p_hook(248, 108, 0.85, color="metal"),
                    p_line([[244, 96], [282, 98], [296, 90], [296, 112], [280, 106], [244, 108]], "tag", 2.6, closed=True, fill=True, opacity=0.35, animate="fade", delay=0.2, span=0.7),
                    p_label(268, 148, "Thread softbait straight", "tag"),
                ]},
                {"duration": 2.5, "shapes": [
                    p_line([[24, 48], [134, 134]], "line", 2.8),
                    p_line([[134, 134], [190, 96], [244, 134]], "leader", 3.2, dashed=True, animate="draw", delay=0.15, span=0.8),
                    p_circle(244, 134, 6, "metal", 2.4, fill=True, opacity=0.45),
                    p_arrow([[148, 116], [190, 82]], "accent", delay=0.3),
                    p_line([[24, 174], [296, 174]], "muted", 2.0, dashed=True),
                    p_label(184, 58, "Cast ahead, twitch along seabed", "accent"),
                ]},
            ],
        },
        "steps": [
            {"title": "Join braid to fluorocarbon", "description": "Tie 1.5–2 m of 15–20 lb fluorocarbon leader to 10–15 lb braid using a Double Uni or FG knot.", "media_url": None, "media_type": None},
            {"title": "Loop knot to jighead", "description": "Tie a 1/4–1 oz jighead onto the leader with a Non-Slip Loop Knot so the lure swims freely.", "media_url": None, "media_type": None},
            {"title": "Rig the softbait straight", "description": "Mark where the hook exits, push the softbait cleanly along the shank, and seat it snug against the jighead.", "media_url": None, "media_type": None},
            {"title": "Cast ahead & hop the bottom", "description": "Cast ahead of your boat drift, let it touch bottom, then lift and pause with slack line on the drop.", "media_url": None, "media_type": None},
        ],
        "translations": {
            "zh-Hans": {
                "title": "软饵钓组（Softbait）",
                "summary": "PE 主线接碳氟前导线，再用防滑环结绑定铅头钩，适合积极搜鱼作钓。",
                "best_for": ["真鲷与新西兰鲹", "漂流搜礁与沙坪", "1/4–1 盎司铅头钩"],
                "tips": [
                    "软饵穿到铅头钩上时务必保持笔直，否则水里会打转拧线。",
                    "尽量选用能在当前水流下沉到底的最轻铅头钩。",
                ],
                "steps": [
                    {"title": "编织线接碳氟前导", "description": "用双单结或 FG 结将 10–15 磅 PE 主线连接 1.5–2 米的 15–20 磅碳氟前导线。"},
                    {"title": "环结绑铅头钩", "description": "用防滑环结绑上 1/4–1 盎司铅头钩，让软饵摆尾更灵活。"},
                    {"title": "笔直穿装软饵", "description": "比好出钩位置后顺着钩柄笔直穿入，顶紧铅头钩固定胶圈。"},
                    {"title": "顺漂流方向跳底搜鱼", "description": "往漂流前方抛投，触底后轻抽两下再放虚线下沉，大多数咬口发生在下沉时。"},
                ],
                "labels": {
                    "10–15 lb braid": "10–15 磅编织线",
                    "1.5–2 m fluorocarbon": "1.5–2 米碳线",
                    "Double Uni / FG": "双单结 / FG 结",
                    "Loop knot to jighead": "环结绑铅头钩",
                    "Thread softbait straight": "笔直装好软饵",
                    "Cast ahead, twitch along seabed": "前抛触底跳抽搜鱼",
                },
            },
            "zh-Hant": {
                "title": "軟餌釣組（Softbait）",
                "summary": "PE 主線接碳氟前導線，再用防滑環結綁定鉛頭鉤，適合積極搜魚作釣。",
                "best_for": ["真鯛與紐西蘭鰺", "漂流搜礁與沙坪", "1/4–1 盎司鉛頭鉤"],
                "tips": [
                    "軟餌穿到鉛頭鉤上時務必保持筆直，否則水裡會打轉擰線。",
                    "盡量選用能在當前水流下沉到底的最輕鉛頭鉤。",
                ],
                "steps": [
                    {"title": "編織線接碳氟前導", "description": "用雙單結或 FG 結將 10–15 磅 PE 主線連接 1.5–2 米的 15–20 磅碳氟前導線。"},
                    {"title": "環結綁鉛頭鉤", "description": "用防滑環結綁上 1/4–1 盎司鉛頭鉤，讓軟餌擺尾更靈活。"},
                    {"title": "筆直穿裝軟餌", "description": "比好出鉤位置後順著鉤柄筆直穿入，頂緊鉛頭鉤固定膠圈。"},
                    {"title": "順漂流方向跳底搜魚", "description": "往漂流前方拋投，觸底後輕抽兩下再放虛線下沉，大多數咬口發生在下沉時。"},
                ],
                "labels": {
                    "10–15 lb braid": "10–15 磅編織線",
                    "1.5–2 m fluorocarbon": "1.5–2 米碳線",
                    "Double Uni / FG": "雙單結 / FG 結",
                    "Loop knot to jighead": "環結綁鉛頭鉤",
                    "Thread softbait straight": "筆直裝好軟餌",
                    "Cast ahead, twitch along seabed": "前拋觸底跳抽搜鱼",
                },
            },
            "ko": {
                "title": "소프트베이트 채비",
                "summary": "합사 원줄과 카본 목줄을 연결한 뒤 루프 매듭으로 지그헤드를 달아 적극적으로 탐색하는 루어 채비입니다.",
                "best_for": ["스내퍼 및 카와이", "여밭·모래밭 드리프트 낚시", "1/4~1oz 지그헤드"],
                "tips": [
                    "웜이 휘어지지 않게 바늘에 일직선으로 꿰어야 물속에서 회전하며 줄이 꼬이지 않습니다.",
                    "조류 속에서 바닥을 찍을 수 있는 가장 가벼운 지그헤드를 쓰세요.",
                ],
                "steps": [
                    {"title": "합사와 카본 목줄 연결", "description": "10~15lb 합사에 15~20lb 카본 목줄 1.5~2m를 더블 유니나 FG 매듭으로 연결합니다."},
                    {"title": "루프 매듭으로 지그헤드 결속", "description": "논슬립 루프 매듭으로 1/4~1oz 지그헤드를 묶어 웜 움직임을 살립니다."},
                    {"title": "웜을 일직선으로 꿰기", "description": "바늘이 나올 위치를 가늠한 뒤 구부러짐 없이 웜을 지그헤드 머리까지 밀어 끼웁니다."},
                    {"title": "흘러가는 방향으로 캐스팅", "description": "배가 흘러가는 앞쪽으로 던져 바닥을 찍은 뒤 톡톡 띄우고 가라앉히기를 반복합니다."},
                ],
                "labels": {
                    "10–15 lb braid": "10~15lb 합사",
                    "1.5–2 m fluorocarbon": "1.5~2m 카본 목줄",
                    "Double Uni / FG": "더블 유니 / FG",
                    "Loop knot to jighead": "지그헤드 루프 매듭",
                    "Thread softbait straight": "웜을 일직선으로 꿰기",
                    "Cast ahead, twitch along seabed": "전방 캐스팅 후 바닥 호핑",
                },
            },
            "hi": {
                "title": "सॉफ्टबेट सेटअप",
                "summary": "सक्रिय ल्यूर फिशिंग के लिए ब्रेड-से-फ्लोरोकार्बन लीडर और लूप नॉट द्वारा जिगहेड से जुड़ा सेटअप।",
                "best_for": ["स्नैपर व काहावाई", "रीफ़ व रेत पर ड्रिफ्ट फिशिंग", "1/4–1 औंस जिगहेड"],
                "tips": [
                    "सॉफ्टबेट को जिगहेड पर बिल्कुल सीधा पिरोएँ ताकि वह पानी में घूमकर लाइन न मरोड़े।",
                    "धारा में समुद्र तल तक पहुँचने वाला सबसे हल्का जिगहेड चुनें।",
                ],
                "steps": [
                    {"title": "ब्रेड से फ्लोरोकार्बन जोड़ें", "description": "10–15 lb ब्रेड को डबल यूनी या FG नॉट से 1.5–2 मी के 15–20 lb लीडर से जोड़ें।"},
                    {"title": "जिगहेड पर लूप नॉट बाँधें", "description": "नॉन-स्लिप लूप नॉट से 1/4–1 औंस जिगहेड बाँधें ताकि ल्यूर आसानी से तैरे।"},
                    {"title": "सॉफ्टबेट सीधा लगाएँ", "description": "हुक निकलने की जगह नापकर सॉफ्टबेट को सीधा हुक पर चढ़ाएँ और सिर पर बैठाएँ।"},
                    {"title": "आगे फेंककर तल पर उछालें", "description": "नाव के बहाव से आगे फेंकें, तल छूने दें, फिर हल्का उठाकर ढीली लाइन पर गिरने दें।"},
                ],
                "labels": {
                    "10–15 lb braid": "10–15 lb ब्रेड",
                    "1.5–2 m fluorocarbon": "1.5–2 मी फ्लोरोकार्बन",
                    "Double Uni / FG": "डबल यूनी / FG",
                    "Loop knot to jighead": "जिगहेड पर लूप नॉट",
                    "Thread softbait straight": "सॉफ्टबेट सीधा पिरोएँ",
                    "Cast ahead, twitch along seabed": "आगे फेंकें व तल पर झटका दें",
                },
            },
        },
    })

    # 11. Surfcasting Rig
    skills.append({
        "id": "surfcasting-rig",
        "slug": "surfcasting-rig",
        "category_id": "rigs",
        "status": "published",
        "sort_order": 4,
        "title": "Surfcasting Rig",
        "summary": "Pulley or clipped-down trace with a breakout sinker to punch big casts past breaking surf.",
        "difficulty": "intermediate",
        "best_for": ["Open surf beaches", "Snapper, kahawai, gurnard & rig", "Heavy swell & cross-current"],
        "tips": [
            "Use a 40–60 lb shock leader (about 2× rod length) so heavy sinkers don't snap main line on the cast.",
            "Clip the baited hook behind a bait clip or imp-clip for streamlined distance.",
        ],
        "media_type": "vector",
        "media_url": None,
        "animation": {
            "viewBox": [320, 200],
            "steps": [
                {"duration": 2.4, "shapes": [
                    p_line([[22, 100], [110, 100]], "line", 3.0),
                    p_line([[118, 100], [278, 100]], "leader", 4.2, animate="draw", delay=0.1, span=0.75),
                    p_circle(114, 100, 5.5, "accent", 2.6, fill=True, opacity=0.35),
                    p_label(66, 78, "Main line", "line"),
                    p_label(204, 78, "50–60 lb shock leader", "leader"),
                ]},
                {"duration": 2.6, "shapes": [
                    p_line([[22, 100], [112, 100]], "line", 3.0),
                    p_line([[112, 100], [234, 100]], "leader", 4.0),
                    *p_swivel(244, 100),
                    p_line([[156, 100], [174, 128], [218, 128]], "tag", 3.4, animate="draw", delay=0.15, span=0.7),
                    p_hook(228, 136, 0.82, circle=True, color="metal"),
                    p_label(188, 160, "Snood & bait clip", "tag"),
                ]},
                {"duration": 2.6, "shapes": [
                    p_line([[22, 100], [112, 100]], "line", 3.0),
                    p_line([[112, 100], [234, 100]], "leader", 4.0),
                    *p_swivel(244, 100),
                    p_line([[254, 100], [278, 100]], "metal", 3.0),
                    p_line([[278, 88], [292, 100], [278, 112], [278, 88]], "metal", 2.6, smooth=False, closed=True, fill=True, opacity=0.3),
                    p_line([[292, 100], [304, 88]], "metal", 2.2),
                    p_line([[292, 100], [304, 112]], "metal", 2.2),
                    p_label(272, 68, "Breakout sinker", "metal"),
                ]},
                {"duration": 2.6, "shapes": [
                    p_line([[22, 54], [250, 152]], "leader", 3.2),
                    p_line([[250, 152], [268, 166]], "metal", 2.8),
                    p_line([[250, 152], [190, 146]], "tag", 3.0, animate="draw", delay=0.15, span=0.75),
                    p_hook(176, 154, 0.78, circle=True, color="metal"),
                    p_line([[22, 184], [298, 184]], "muted", 2.0, dashed=True),
                    p_label(128, 168, "Hook unclips on splashdown", "accent"),
                ]},
            ],
        },
        "steps": [
            {"title": "Tie a heavy shock leader", "description": "Join a 50–60 lb shock leader (~2× your rod length) to the main line so heavy casts won't snap.", "media_url": None, "media_type": None},
            {"title": "Rig snood & bait clip", "description": "Attach a 40–60 cm hook snood via a swivel or dropper loop above a bait clip / impact shield.", "media_url": None, "media_type": None},
            {"title": "Attach breakout sinker", "description": "Clip a 4–6 oz wired breakout sinker onto the bottom link to grip sandy surf bottoms.", "media_url": None, "media_type": None},
            {"title": "Cast beyond the breakers", "description": "Tuck the baited hook into the clip for distance; it releases cleanly on splashdown and anchors in the gutter.", "media_url": None, "media_type": None},
        ],
        "translations": {
            "zh-Hans": {
                "title": "滩钓远投钓组（Surfcasting）",
                "summary": "搭配爪铅（锚铅）与防缠别针扣，把鱼饵稳定抛过碎浪区、锚定在沙滩深沟。",
                "best_for": ["开阔海滩冲浪区", "真鲷、新西兰鲹、角鱼与星鲨", "大浪与横向沿岸流"],
                "tips": [
                    "先接约两倍竿长的 40–60 磅防爆先导线，避免大力抛重铅时断线。",
                    "抛投前将钩饵卡入饵扣，减少风阻增加抛距，落水即自动脱开。",
                ],
                "steps": [
                    {"title": "接粗号防爆先导线", "description": "主线接上约两倍竿长的 50–60 磅粗先导线，承受大力甩投冲击。"},
                    {"title": "装子线与饵扣", "description": "在底部别针上方通过八字环或支线环接 40–60 厘米钩线，并配合饵扣使用。"},
                    {"title": "挂带爪锚铅", "description": "最底端扣上 4–6 盎司（约 110–170 克）带铁丝抓爪的锚铅以抓牢沙底。"},
                    {"title": "抛过浪区稳住沙沟", "description": "将鱼饵卡入饵扣远投至浪外深沟，落水瞬间鱼钩自动脱扣、锚铅抓底。"},
                ],
                "labels": {
                    "Main line": "主线",
                    "50–60 lb shock leader": "50–60 磅先导线",
                    "Snood & bait clip": "钩线与饵扣",
                    "Breakout sinker": "抓沙爪铅",
                    "Hook unclips on splashdown": "落水自动脱扣",
                },
            },
            "zh-Hant": {
                "title": "灘釣遠投釣組（Surfcasting）",
                "summary": "搭配爪鉛（錨鉛）與防纏別針扣，把魚餌穩定拋過碎浪區、錨定在沙灘深溝。",
                "best_for": ["開闊海灘衝浪區", "真鯛、紐西蘭鰺、角魚與星鯊", "大浪與橫向沿岸流"],
                "tips": [
                    "先接約兩倍竿長的 40–60 磅防爆先導線，避免大力拋重鉛時斷線。",
                    "拋投前將鉤餌卡入餌扣，減少風阻增加拋距，落水即自動脫開。",
                ],
                "steps": [
                    {"title": "接粗號防爆先導線", "description": "主線接上約兩倍竿長的 50–60 磅粗先導線，承受大力甩投衝擊。"},
                    {"title": "裝子線與餌扣", "description": "在底部別針上方透過轉環或支線環接 40–60 厘米鉤線，並配合餌扣使用。"},
                    {"title": "掛帶爪錨鉛", "description": "最底端扣上 4–6 盎司（約 110–170 克）帶鐵絲抓爪的錨鉛以抓牢沙底。"},
                    {"title": "拋過浪區穩住沙溝", "description": "將魚餌卡入餌扣遠投至浪外深溝，落水瞬間魚鉤自動脫扣、錨鉛抓底。"},
                ],
                "labels": {
                    "Main line": "主線",
                    "50–60 lb shock leader": "50–60 磅先導線",
                    "Snood & bait clip": "鉤線與餌扣",
                    "Breakout sinker": "抓沙爪鉛",
                    "Hook unclips on splashdown": "落水自動脫扣",
                },
            },
            "ko": {
                "title": "서프캐스팅(원투) 채비",
                "summary": "와이어(스파이크) 봉돌과 베이트 클립을 결합해 부서지는 파도를 넘어 멀리 캐스팅하고 조류를 버티는 채비입니다.",
                "best_for": ["개방된 모래 해변", "스내퍼, 카와이, 거나드 등", "높은 파도와 옆 조류"],
                "tips": [
                    "무거운 봉돌 캐스팅 시 원줄이 끊어지지 않도록 낚싯대 길이의 약 2배 길이로 40~60lb 쇼크리더를 연결하세요.",
                    "미끼 바늘을 베이트 클립에 걸면 공기 저항이 줄어 비거리가 크게 늘어납니다.",
                ],
                "steps": [
                    {"title": "굵은 쇼크리더 연결", "description": "원줄에 낚싯대 길이의 2배 정도 되는 50~60lb 쇼크리더를 묶습니다."},
                    {"title": "목줄과 베이트 클립 장착", "description": "도래나 루프를 이용해 40~60cm 바늘 목줄을 달고 아래쪽에 베이트 클립을 배치합니다."},
                    {"title": "스파이크 봉돌 달기", "description": "맨 아래 스냅에 모래 바닥을 단단히 잡는 4~6oz 와이어 봉돌을 겁니다."},
                    {"title": "파도 너머로 원투", "description": "바늘을 클립에 걸고 멀리 던지면 착수 시 자동으로 풀려 물골에 자리 잡습니다."},
                ],
                "labels": {
                    "Main line": "원줄",
                    "50–60 lb shock leader": "50~60lb 쇼크리더",
                    "Snood & bait clip": "목줄 및 베이트 클립",
                    "Breakout sinker": "스파이크 봉돌",
                    "Hook unclips on splashdown": "착수 시 클립 자동 해제",
                },
            },
            "hi": {
                "title": "सर्फकास्टिंग रिग",
                "summary": "टूटती लहरों के पार लंबी कास्ट करने और रेतीली खाई में जमने के लिए ब्रेकआउट सिंकर व क्लिप वाली रिग।",
                "best_for": ["खुले सर्फ बीच", "स्नैपर, काहावाई, गर्नर्ड व रिग", "तेज़ लहरें व क्रॉस-करंट"],
                "tips": [
                    "रॉड की लगभग दोगुनी लंबाई का 40–60 lb शॉक लीडर लगाएँ ताकि भारी सिंकर फेंकते समय लाइन न टूटे।",
                    "लंबी दूरी के लिए चारा लगे हुक को बेट क्लिप में फँसाएँ।",
                ],
                "steps": [
                    {"title": "मज़बूत शॉक लीडर जोड़ें", "description": "मुख्य लाइन से अपनी रॉड की दोगुनी लंबाई का 50–60 lb शॉक लीडर बाँधें।"},
                    {"title": "स्नूड व बेट क्लिप लगाएँ", "description": "बेट क्लिप के ऊपर स्विवेल या ड्रॉपर लूप से 40–60 सेमी हुक स्नूड जोड़ें।"},
                    {"title": "ब्रेकआउट सिंकर लगाएँ", "description": "निचले लिंक पर रेतीले तल को पकड़ने वाला 4–6 औंस वायर्ड ब्रेकआउट सिंकर लगाएँ।"},
                    {"title": "लहरों के पार फेंकें", "description": "हुक को क्लिप में फँसाकर दूर फेंकें; पानी पर गिरते ही यह खुल जाता है और तल में जम जाता है।"},
                ],
                "labels": {
                    "Main line": "मुख्य लाइन",
                    "50–60 lb shock leader": "50–60 lb शॉक लीडर",
                    "Snood & bait clip": "स्नूड व बेट क्लिप",
                    "Breakout sinker": "ब्रेकआउट सिंकर",
                    "Hook unclips on splashdown": "पानी पर गिरते ही हुक खुलता है",
                },
            },
        },
    })

    # 12. Iki Jime & Bleeding
    skills.append({
        "id": "iki-jime-bleeding",
        "slug": "iki-jime-bleeding",
        "category_id": "care-safety",
        "status": "published",
        "sort_order": 0,
        "title": "Iki Jime & Bleeding",
        "summary": "Humanely dispatch kept fish immediately, bleed cleanly, and chill in an ice slurry for peak eating quality.",
        "difficulty": "beginner",
        "best_for": ["All kept table fish", "Peak flesh quality", "Humane dispatch"],
        "tips": [
            "Measure first—only iki jime a fish once you are sure it is legal size and within your daily bag limit.",
            "A 2:1 crushed ice to seawater slurry chills fish much faster than dry ice or a bare chilly bin.",
        ],
        "media_type": "vector",
        "media_url": None,
        "animation": {
            "viewBox": [320, 200],
            "steps": [
                {"duration": 2.4, "shapes": [
                    p_fish(164, 102, 1.35, color="line"),
                    p_line([[74, 152], [254, 152]], "accent", 3.0, smooth=False),
                    p_line([[74, 144], [74, 152], [119, 152], [119, 146], [164, 152], [209, 146], [209, 152], [254, 152], [254, 144]], "accent", 2.2, smooth=False),
                    p_label(164, 174, "Measure & confirm legal size first", "accent"),
                ]},
                {"duration": 2.6, "shapes": [
                    p_fish(164, 108, 1.35, color="line"),
                    p_circle(118, 92, 6, "danger", 2.8, fill=True, opacity=0.4, animate="pulse", delay=0.1, span=0.8),
                    p_line([[94, 46], [116, 86]], "metal", 3.8, smooth=False, animate="draw", delay=0.15, span=0.65),
                    p_label(172, 46, "Spike brain behind & above eye", "danger"),
                ]},
                {"duration": 2.6, "shapes": [
                    p_fish(164, 104, 1.35, color="line"),
                    p_line([[132, 102], [126, 126]], "danger", 3.6, animate="draw", delay=0.15, span=0.7),
                    p_arrow([[126, 134], [122, 158]], "danger", delay=0.35),
                    p_label(164, 174, "Cut gill rakers & bleed in water", "danger"),
                ]},
                {"duration": 2.4, "shapes": [
                    p_line([[68, 86], [252, 86], [244, 162], [76, 162]], "accent", 3.2, smooth=False, closed=True, fill=True, opacity=0.14),
                    p_fish(160, 128, 1.0, color="line"),
                    p_line([[94, 100], [108, 100], [108, 114], [94, 114]], "accent", 2.0, smooth=False, closed=True),
                    p_line([[206, 98], [220, 98], [220, 112], [206, 112]], "accent", 2.0, smooth=False, closed=True),
                    p_label(160, 62, "Chill immediately in salt-ice slurry", "accent"),
                ]},
            ],
        },
        "steps": [
            {"title": "Measure before keeping", "description": "Confirm the fish meets the local minimum legal size and fits your bag limit before dispatching.", "media_url": None, "media_type": None},
            {"title": "Spike the brain immediately", "description": "Insert an iki spike firmly behind and slightly above the eye until the fish twitches and fins flare.", "media_url": None, "media_type": None},
            {"title": "Bleed cleanly", "description": "Cut the gill arches (or under the gill plate) and place the fish in a bucket of seawater for a couple of minutes to bleed.", "media_url": None, "media_type": None},
            {"title": "Chill in salt-ice slurry", "description": "Transfer straight into a chilly bin filled with 2 parts ice to 1 part seawater—never let fish bake in the sun.", "media_url": None, "media_type": None},
        ],
        "translations": {
            "zh-Hans": {
                "title": "神经绞杀与放血（Iki Jime）",
                "summary": "立刻人道处置打算留下的食用鱼，并放血冰镇，最大程度锁住鲜嫩肉质。",
                "best_for": ["所有留下的食用鱼", "提升鱼肉鲜度口感", "人道快速处置"],
                "tips": [
                    "先量尺寸——确认达到当地合法尺寸且未超每日限额后再动手。",
                    "2 份碎冰加 1 份海水的冰水混合物降温速度远超干冰块或空保温箱。",
                ],
                "steps": [
                    {"title": "先量尺寸确认合法", "description": "动手前先核对鱼体长度是否达到当地最小合法尺寸与限额要求。"},
                    {"title": "立即针刺脑部（Iki）", "description": "将放血针刺入鱼眼后上方脑部位置，鱼身抽动、鱼鳍张开即完成处置。"},
                    {"title": "剪鳃放血", "description": "剪断鳃弓血管后放入海水桶中放血约两分钟。"},
                    {"title": "立即冰盐水镇鲜", "description": "放血后立刻放入 2:1 碎冰加海水的冰浆保温箱中，切勿日晒。"},
                ],
                "labels": {
                    "Measure & confirm legal size first": "先测量确认合法尺寸",
                    "Spike brain behind & above eye": "从眼后上方刺入脑部",
                    "Cut gill rakers & bleed in water": "剪鳃放血",
                    "Chill immediately in salt-ice slurry": "立即放入冰盐水浆保鲜",
                },
            },
            "zh-Hant": {
                "title": "神經絞殺與放血（Iki Jime）",
                "summary": "立刻人道處置打算留下的食用魚，並放血冰鎮，最大程度鎖住鮮嫩肉質。",
                "best_for": ["所有留下的食用魚", "提升魚肉鮮度口感", "人道快速處置"],
                "tips": [
                    "先量尺寸——確認達到當地合法尺寸且未超每日限額後再動手。",
                    "2 份碎冰加 1 份海水的冰水混合物降溫速度遠超乾冰塊或空保溫箱。",
                ],
                "steps": [
                    {"title": "先量尺寸確認合法", "description": "動手前先核對魚體長度是否達到當地最小合法尺寸與限額要求。"},
                    {"title": "立即針刺腦部（Iki）", "description": "將放血針刺入魚眼後上方腦部位置，魚身抽動、魚鰭張開即完成處置。"},
                    {"title": "剪鰓放血", "description": "剪斷鰓弓血管後放入海水桶中放血約兩分鐘。"},
                    {"title": "立即冰鹽水鎮鮮", "description": "放血後立刻放入 2:1 碎冰加海水的冰漿保溫箱中，切勿日曬。"},
                ],
                "labels": {
                    "Measure & confirm legal size first": "先測量確認合法尺寸",
                    "Spike brain behind & above eye": "從眼後上方刺入腦部",
                    "Cut gill rakers & bleed in water": "剪鰓放血",
                    "Chill immediately in salt-ice slurry": "立即放入冰鹽水漿保鮮",
                },
            },
            "ko": {
                "title": "이케지메(신경마비) 및 피빼기",
                "summary": "잡은 식용 어류를 즉시 인도적으로 처리하고 피를 뺀 뒤 해수 얼음물에 식혀 최상의 선도와 맛을 유지합니다.",
                "best_for": ["식용으로 가져갈 모든 어종", "최고의 육질 유지", "인도적 즉시 처리"],
                "tips": [
                    "먼저 계측하세요—현지 금지체장과 포획량 한도를 확인한 뒤에만 처리해야 합니다.",
                    "얼음 2 : 바닷물 1 비율의 슬러시는 마른 얼음만 넣은 쿨러보다 훨씬 빠르게 식힙니다.",
                ],
                "steps": [
                    {"title": "먼저 법적 체장 확인", "description": "처리하기 전에 지역 최소 체장과 1일 포획 한도에 맞는지 먼저 확인합니다."},
                    {"title": "즉시 뇌 천자(이케지메)", "description": "눈 뒤쪽 위 대각선 방향으로 송곳을 찔러 물고기가 움찔하며 지느러미가 펴지게 합니다."},
                    {"title": "아가미 피빼기", "description": "아가미 갈퀴(혈관)를 자르고 바닷물을 담은 통에 1~2분간 담가 피를 뺍니다."},
                    {"title": "해수 얼음 슬러시에 즉시 냉각", "description": "햇볕에 두지 말고 얼음과 바닷물을 섞은 쿨러에 바로 넣어 차갑게 보관합니다."},
                ],
                "labels": {
                    "Measure & confirm legal size first": "먼저 법적 체장 확인",
                    "Spike brain behind & above eye": "눈 뒤 위쪽 뇌 천자",
                    "Cut gill rakers & bleed in water": "아가미 자르고 물속에서 피빼기",
                    "Chill immediately in salt-ice slurry": "해수 얼음물에 즉시 냉각",
                },
            },
            "hi": {
                "title": "इकी जिमे व ब्लीडिंग",
                "summary": "रखने वाली मछली को तुरंत मानवीय तरीके से निष्क्रिय करें, खून निकालें और सर्वोत्तम स्वाद के लिए बर्फ के घोल में ठंडा करें।",
                "best_for": ["खाने के लिए रखी हर मछली", "मांस की बेहतरीन गुणवत्ता", "त्वरित मानवीय निपटान"],
                "tips": [
                    "पहले नापें—केवल तभी इकी जिमे करें जब आप पक्का हों कि मछली कानूनी आकार और सीमा के अंदर है।",
                    "2:1 कुटी बर्फ और समुद्री पानी का घोल सूखी बर्फ से कहीं तेज़ी से मछली को ठंडा करता है।",
                ],
                "steps": [
                    {"title": "रखने से पहले नापें", "description": "तय करें कि मछली स्थानीय न्यूनतम कानूनी लंबाई और दैनिक सीमा के भीतर है।"},
                    {"title": "तुरंत दिमाग सुन्न करें", "description": "आँख के पीछे और थोड़ा ऊपर इकी स्पाइक मज़बूती से डालें जब तक मछली झटके से शांत न हो।"},
                    {"title": "खून साफ़ निकालें", "description": "गलफड़ों की नली काटें और खून निकलने के लिए मछली को दो मिनट समुद्री पानी की बाल्टी में रखें।"},
                    {"title": "बर्फ़ के घोल में ठंडा करें", "description": "तुरंत 2 भाग बर्फ़ और 1 भाग समुद्री पानी वाले चिली बिन में रखें—धूप में कभी न छोड़ें।"},
                ],
                "labels": {
                    "Measure & confirm legal size first": "पहले नापकर कानूनी आकार पक्का करें",
                    "Spike brain behind & above eye": "आँख के पीछे-ऊपर स्पाइक करें",
                    "Cut gill rakers & bleed in water": "गलफड़े काटकर पानी में खून निकालें",
                    "Chill immediately in salt-ice slurry": "तुरंत नमकीन बर्फ़ घोल में रखें",
                },
            },
        },
    })

    # 13. Catch & Release
    skills.append({
        "id": "catch-and-release",
        "slug": "catch-and-release",
        "category_id": "care-safety",
        "status": "published",
        "sort_order": 1,
        "title": "Catch & Release",
        "summary": "Protect undersize or released fish so they swim away healthy and survive.",
        "difficulty": "beginner",
        "best_for": ["Undersize fish", "Breeding-size snapper", "Sports catch & release"],
        "tips": [
            "Keep fish out of water for no longer than it takes to hold your breath.",
            "If a fish is hooked deep in the throat or gut, cut the line close to the mouth—never wrench the hook out.",
        ],
        "media_type": "vector",
        "media_url": None,
        "animation": {
            "viewBox": [320, 200],
            "steps": [
                {"duration": 2.4, "shapes": [
                    p_fish(164, 108, 1.3, color="line"),
                    p_line([[96, 152], [232, 152]], "accent", 4.0, animate="pulse", delay=0.1, span=0.8),
                    p_circle(124, 62, 7, "accent", 2.2, fill=True, opacity=0.35),
                    p_circle(144, 52, 5, "accent", 2.2, fill=True, opacity=0.35),
                    p_label(164, 174, "Wet hands & wet measure mat", "accent"),
                ]},
                {"duration": 2.5, "shapes": [
                    p_fish(160, 108, 1.3, color="line"),
                    p_line([[128, 134], [192, 134]], "line", 3.6),
                    p_circle(160, 108, 36, "danger", 2.4, dashed=True),
                    p_line([[104, 86], [116, 104]], "danger", 2.6, smooth=False),
                    p_label(160, 44, "Support belly — never hold by gills or eyes", "danger"),
                ]},
                {"duration": 2.6, "shapes": [
                    p_fish(160, 104, 1.3, color="line"),
                    p_hook(106, 114, 0.8, color="metal"),
                    p_line([[42, 106], [96, 110]], "leader", 3.0),
                    p_line([[72, 86], [84, 126]], "danger", 2.6, smooth=False, animate="draw", delay=0.2, span=0.5),
                    p_label(164, 166, "Use pliers, or cut line if deep-hooked", "tag"),
                ]},
                {"duration": 2.6, "shapes": [
                    p_line([[24, 92], [80, 86], [140, 94], [200, 86], [260, 94], [296, 90]], "accent", 2.2, dashed=True),
                    p_fish(164, 126, 1.2, color="line"),
                    p_arrow([[214, 126], [266, 126]], "accent", delay=0.2),
                    p_label(164, 168, "Support upright in water until it swims", "accent"),
                ]},
            ],
        },
        "steps": [
            {"title": "Wet hands & mat", "description": "Always wet your hands, towel, and measure mat before touching the fish to protect its slime coat.", "media_url": None, "media_type": None},
            {"title": "Support horizontally", "description": "Cradle the fish horizontally under its belly—never lift large fish vertically or touch the gills or eyes.", "media_url": None, "media_type": None},
            {"title": "Unhook gently or cut line", "description": "Back the hook out quickly with pliers; if swallowed deep, cut the trace close to the mouth.", "media_url": None, "media_type": None},
            {"title": "Revive & release gently", "description": "Lower the fish head-first into the water and support it upright until it kicks away strongly.", "media_url": None, "media_type": None},
        ],
        "translations": {
            "zh-Hans": {
                "title": "科学放流（Catch & Release）",
                "summary": "妥善保护未达标或放流鱼，大幅提高其放回大海后的存活率。",
                "best_for": ["未达标幼鱼", "繁殖期大母鲷", "运动钓获放流"],
                "tips": [
                    "鱼离开水面的时间最好不要超过你屏住呼吸的时间。",
                    "若鱼吞钩太深至咽喉或腹中，直接在嘴边剪断子线——切勿硬扯鱼钩。",
                ],
                "steps": [
                    {"title": "先打湿双手与量鱼垫", "description": "碰触鱼身前先用海水打湿双手、湿布与量鱼尺，避免刮伤鱼体表面黏液保护层。"},
                    {"title": "水平托住鱼腹", "description": "双手水平托住鱼腹与尾部——切勿抠鳃、抠眼或单手垂直拎起大鱼。"},
                    {"title": "轻巧摘钩或剪线", "description": "用路亚钳迅速顺势退钩；若吞钩过深，在嘴边剪断子线即可。"},
                    {"title": "扶正缓鱼后放归", "description": "鱼头朝前轻放入水，扶稳鱼身直到它恢复力气自行游走。"},
                ],
                "labels": {
                    "Wet hands & wet measure mat": "先打湿双手与量鱼垫",
                    "Support belly — never hold by gills or eyes": "托住鱼腹——切勿抠鳃或抠眼",
                    "Use pliers, or cut line if deep-hooked": "用钳退钩，吞深直接剪线",
                    "Support upright in water until it swims": "水中扶正待其自行游走",
                },
            },
            "zh-Hant": {
                "title": "科學放流（Catch & Release）",
                "summary": "妥善保護未達標或放流魚，大幅提高其放回大海後的存活率。",
                "best_for": ["未達標幼魚", "繁殖期大母鯛", "運動釣獲放流"],
                "tips": [
                    "魚離開水面的時間最好不要超過你屏住呼吸的時間。",
                    "若魚吞鉤太深至咽喉或腹中，直接在嘴邊剪斷子線——切勿硬扯魚鉤。",
                ],
                "steps": [
                    {"title": "先沾濕雙手與量魚墊", "description": "碰觸魚身前先用海水沾濕雙手、濕布與量魚尺，避免刮傷魚體表面黏液保護層。"},
                    {"title": "水平托住魚腹", "description": "雙手水平托住魚腹與尾部——切勿摳鰓、摳眼或單手垂直拎起大魚。"},
                    {"title": "輕巧摘鉤或剪線", "description": "用路亞鉗迅速順勢退鉤；若吞鉤過深，在嘴邊剪斷子線即可。"},
                    {"title": "扶正緩魚後放歸", "description": "魚頭朝前輕放入水，扶穩魚身直到牠恢復力氣自行游走。"},
                ],
                "labels": {
                    "Wet hands & wet measure mat": "先沾濕雙手與量魚墊",
                    "Support belly — never hold by gills or eyes": "托住魚腹——切勿摳鰓或摳眼",
                    "Use pliers, or cut line if deep-hooked": "用鉗退鉤，吞深直接剪線",
                    "Support upright in water until it swims": "水中扶正待其自行游走",
                },
            },
            "ko": {
                "title": "캐치 앤 릴리즈 (방생)",
                "summary": "기준 미달 어종이나 방생할 물고기를 다치지 않게 다루어 건강하게 돌아가도록 돕습니다.",
                "best_for": ["금지체장 미달 어류", "산란기 대물 스내퍼", "스포츠 방생 낚시"],
                "tips": [
                    "물고기가 물 밖에 나와 있는 시간은 숨을 참을 수 있는 시간보다 짧게 유지하세요.",
                    "바늘을 깊게 삼켰다면 억지로 빼지 말고 입 가까이에서 목줄을 자르세요.",
                ],
                "steps": [
                    {"title": "손과 계측자 적시기", "description": "물고기의 점액 보호막이 벗겨지지 않도록 만지기 전 항상 손과 계측자를 바닷물로 적십니다."},
                    {"title": "수평으로 배 받치기", "description": "큰 물고기를 세로로 매달거나 아가미·눈을 만지지 말고 배 아래를 수평으로 받쳐 듭니다."},
                    {"title": "플라이어로 빼거나 줄 자르기", "description": "플라이어로 빠르게 바늘을 빼고, 목 깊숙이 삼켰다면 입 바로 앞에서 줄을 자릅니다."},
                    {"title": "물속에서 회복시켜 보내기", "description": "머리부터 천천히 물에 넣고 스스로 힘차게 헤엄쳐 갈 때까지 똑바로 받쳐줍니다."},
                ],
                "labels": {
                    "Wet hands & wet measure mat": "젖은 손과 젖은 계측자",
                    "Support belly — never hold by gills or eyes": "배 받치기 — 아가미·눈 잡기 금지",
                    "Use pliers, or cut line if deep-hooked": "플라이어 사용, 깊게 삼키면 줄 절단",
                    "Support upright in water until it swims": "스스로 헤엄칠 때까지 물속에서 받치기",
                },
            },
            "hi": {
                "title": "कैच एंड रिलीज़",
                "summary": "छोटी या छोड़ी जाने वाली मछलियों को सुरक्षित संभालें ताकि वे स्वस्थ तैरकर जीवित रहें।",
                "best_for": ["कम लंबाई की मछलियाँ", "प्रजनन आकार के स्नैपर", "खेल भावना से मछली छोड़ना"],
                "tips": [
                    "मछली को पानी से बाहर उतनी ही देर रखें जितनी देर आप साँस रोक सकते हैं।",
                    "अगर हुक गले या पेट में गहराई तक चला जाए तो मुँह के पास लाइन काट दें—ज़बरदस्ती न खींचें।",
                ],
                "steps": [
                    {"title": "हाथ व नापने की मैट गीली करें", "description": "मछली की सुरक्षात्मक परत बचाने के लिए छूने से पहले हाथ और मैट गीले करें।"},
                    {"title": "सीधा सहारा दें", "description": "मछली को पेट के नीचे से सीधा सहारा दें—गलफड़ों या आँखों से कभी न पकड़ें।"},
                    {"title": "धीरे निकालें या लाइन काटें", "description": "प्लायर्स से जल्दी हुक निकालें; गहरे निगलने पर मुँह के पास से लाइन काट दें।"},
                    {"title": "पानी में सीधा रखकर छोड़ें", "description": "सिर की ओर से पानी में उतारें और जब तक वह खुद तेज़ी से न तैरे, सीधा पकड़े रहें।"},
                ],
                "labels": {
                    "Wet hands & wet measure mat": "हाथ और मैट गीले रखें",
                    "Support belly — never hold by gills or eyes": "पेट से संभालें — गलफड़े या आँख नहीं",
                    "Use pliers, or cut line if deep-hooked": "प्लायर्स उपयोग करें या गहरे हुक पर लाइन काटें",
                    "Support upright in water until it swims": "तैरने तक पानी में सीधा सहारा दें",
                },
            },
        },
    })

    # 14. Circle Hooks vs. J-Hooks
    skills.append({
        "id": "circle-vs-j-hooks",
        "slug": "circle-vs-j-hooks",
        "category_id": "care-safety",
        "status": "published",
        "sort_order": 2,
        "title": "Circle Hooks vs. J-Hooks",
        "summary": "Why circle hooks corner-hook fish for easy release, and how to strike differently with each hook.",
        "difficulty": "beginner",
        "best_for": ["Ledger & livebait rigs", "High catch-and-release survival", "Snapper & kingfish"],
        "tips": [
            "With a circle hook, do NOT strike hard—point the rod toward the fish and wind steadily until the rod loads up.",
            "Keep the gap between hook point and shank open; avoid burying a circle hook inside chunky bait.",
        ],
        "media_type": "vector",
        "media_url": None,
        "animation": {
            "viewBox": [320, 200],
            "steps": [
                {"duration": 2.4, "shapes": [
                    p_hook(96, 100, 1.35, circle=True, color="accent"),
                    p_hook(224, 100, 1.35, circle=False, color="tag"),
                    p_label(96, 46, "Circle hook (inward point)", "accent"),
                    p_label(224, 46, "J-hook (straight point)", "tag"),
                ]},
                {"duration": 2.6, "shapes": [
                    p_fish(164, 104, 1.35, color="line"),
                    p_hook(106, 114, 0.72, circle=True, color="accent"),
                    p_arrow([[76, 118], [46, 118]], "accent", delay=0.2),
                    p_label(164, 166, "Circle slides out & catches lip corner", "accent"),
                ]},
                {"duration": 2.6, "shapes": [
                    p_fish(164, 104, 1.35, color="line"),
                    p_hook(150, 106, 0.72, circle=False, color="danger"),
                    p_circle(152, 106, 16, "danger", 2.2, dashed=True, animate="pulse", delay=0.1, span=0.8),
                    p_label(164, 166, "J-hook risks gut-hooking if swallowed", "danger"),
                ]},
                {"duration": 2.5, "shapes": [
                    p_line([[44, 140], [136, 98], [214, 96]], "accent", 3.6),
                    p_arrow([[166, 72], [234, 72]], "accent", delay=0.2),
                    p_label(160, 50, "Circle hook: wind steadily, don't jerk!", "accent"),
                    p_label(160, 168, "J-hook: crisp upward strike on bite", "tag"),
                ]},
            ],
        },
        "steps": [
            {"title": "Compare the hook points", "description": "A circle hook point curves sharply inward toward the shank; a J-hook point runs parallel to the shank.", "media_url": None, "media_type": None},
            {"title": "Corner-jaw hookups", "description": "As a fish turns away with a circle hook, the inward point slides past soft tissue and rotates cleanly into the corner of the mouth.", "media_url": None, "media_type": None},
            {"title": "Why gut-hooking drops", "description": "Because the point is shielded until it hits the jaw corner, circle hooks dramatically reduce deep gut-hooking on released fish.", "media_url": None, "media_type": None},
            {"title": "Set the hook differently", "description": "With circle hooks, wind steadily to load the rod instead of jerking—yanking can pull the hook straight out.", "media_url": None, "media_type": None},
        ],
        "translations": {
            "zh-Hans": {
                "title": "圆头钩与 J 形钩的区别",
                "summary": "了解为何圆头钩容易钩在鱼嘴角便于放流，以及两种鱼钩截然不同的刺鱼手法。",
                "best_for": ["串钩与活饵钓组", "提高放流存活率", "真鲷与琥珀鱼（Kingfish）"],
                "tips": [
                    "使用圆头钩时切忌猛抽扬竿——只需稳步摇轮收线，让鱼竿弯起来即可。",
                    "保持钩尖与钩柄之间的开口畅通，不要把整颗圆头钩埋死在厚鱼肉饵里。",
                ],
                "steps": [
                    {"title": "对比钩尖方向", "description": "圆头钩的钩尖明显向内弯向钩柄；J 形钩的钩尖则与钩柄基本平行。"},
                    {"title": "精准挂住鱼嘴角", "description": "鱼含饵转身时，圆头钩会顺滑滑到嘴角并自动旋转钩牢嘴唇边缘。"},
                    {"title": "大幅减少吞钩伤鱼", "description": "内扣钩尖不易挂住喉咙和胃部，大幅降低小鱼因深吞钩而死亡的风险。"},
                    {"title": "扬竿手法完全不同", "description": "用圆头钩时不要猛抽刺鱼，只需稳步摇轮收紧让鱼竿受力，猛抽反而会直接扯出钩。"},
                ],
                "labels": {
                    "Circle hook (inward point)": "圆头钩（内扣钩尖）",
                    "J-hook (straight point)": "J 形钩（直向钩尖）",
                    "Circle slides out & catches lip corner": "圆头钩滑向并钩牢嘴角",
                    "J-hook risks gut-hooking if swallowed": "J 形钩吞深易伤内脏",
                    "Circle hook: wind steadily, don't jerk!": "圆头钩：匀速收线，别猛抽！",
                    "J-hook: crisp upward strike on bite": "J 形钩：见口干脆向上扬竿",
                },
            },
            "zh-Hant": {
                "title": "圓頭鉤與 J 形鉤的區別",
                "summary": "了解為何圓頭鉤容易鉤在魚嘴角便於放流，以及兩種魚鉤截然不同的刺魚手法。",
                "best_for": ["串鉤與活餌釣組", "提高放流存活率", "真鯛與琥珀魚（Kingfish）"],
                "tips": [
                    "使用圓頭鉤時切忌猛抽揚竿——只需穩步搖輪收線，讓魚竿彎起來即可。",
                    "保持鉤尖與鉤柄之間的開口暢通，不要把整顆圓頭鉤埋死在厚魚肉餌裡。",
                ],
                "steps": [
                    {"title": "對比鉤尖方向", "description": "圓頭鉤的鉤尖明顯向內彎向鉤柄；J 形鉤的鉤尖則與鉤柄基本平行。"},
                    {"title": "精準掛住魚嘴角", "description": "魚含餌轉身時，圓頭鉤會順滑滑到嘴角並自動旋轉鉤牢嘴唇邊緣。"},
                    {"title": "大幅減少吞鉤傷魚", "description": "內扣鉤尖不易掛住喉嚨和胃部，大幅降低小魚因深吞鉤而死亡的風險。"},
                    {"title": "揚竿手法完全不同", "description": "用圓頭鉤時不要猛抽刺魚，只需穩步搖輪收緊讓魚竿受力，猛抽反而會直接扯出鉤。"},
                ],
                "labels": {
                    "Circle hook (inward point)": "圓頭鉤（內扣鉤尖）",
                    "J-hook (straight point)": "J 形鉤（直向鉤尖）",
                    "Circle slides out & catches lip corner": "圓頭鉤滑向並鉤牢嘴角",
                    "J-hook risks gut-hooking if swallowed": "J 形钩吞深易傷內臟",
                    "Circle hook: wind steadily, don't jerk!": "圓頭鉤：勻速收線，別猛抽！",
                    "J-hook: crisp upward strike on bite": "J 形鉤：見口乾脆向上揚竿",
                },
            },
            "ko": {
                "title": "서클 훅 vs 일반 J 훅",
                "summary": "서클 훅이 왜 물고기 입술 귀퉁이에 걸려 방생에 유리한지, 그리고 두 바늘의 챔질법 차이를 배웁니다.",
                "best_for": ["레저·생미끼 채비", "방생 생존율 향상", "스내퍼 및 킹피시"],
                "tips": [
                    "서클 훅을 쓸 때는 세게 챔질하지 마세요. 낚싯대를 고기 쪽으로 향하고 릴만 꾸준히 감아 텐션을 실어주세요.",
                    "바늘 끝과 허리 사이 간격이 막히지 않도록 덩어리 미끼에 바늘을 깊게 파묻지 마세요.",
                ],
                "steps": [
                    {"title": "바늘 끝 모양 비교", "description": "서클 훅은 바늘 끝이 안쪽(허리 쪽)으로 굽어 있고, J 훅은 허리와 나란히 뻗어 있습니다."},
                    {"title": "입술 가장자리 걸림", "description": "물고기가 미끼를 물고 돌아설 때 서클 훅은 목 안을 미끄러져 나와 입술 귀퉁이에 정확히 회전해 걸립니다."},
                    {"title": "바늘 삼킴 방지", "description": "안쪽으로 꺾인 끝 덕분에 내장에 걸리는 일이 크게 줄어 방생 시 생존율이 높아집니다."},
                    {"title": "서로 다른 챔질 방법", "description": "서클 훅은 채지 말고 꾸준히 감아 들이세요. 세게 채면 오히려 바늘이 그대로 빠져나옵니다."},
                ],
                "labels": {
                    "Circle hook (inward point)": "서클 훅 (안쪽 굽은 끝)",
                    "J-hook (straight point)": "J 훅 (직선 끝)",
                    "Circle slides out & catches lip corner": "서클 훅: 입술 귀퉁이에 걸림",
                    "J-hook risks gut-hooking if swallowed": "J 훅: 삼키면 내장 걸림 위험",
                    "Circle hook: wind steadily, don't jerk!": "서클 훅: 채지 말고 꾸준히 릴링!",
                    "J-hook: crisp upward strike on bite": "J 훅: 입질 시 힘있게 위로 챔질",
                },
            },
            "hi": {
                "title": "सर्कल हुक बनाम J-हुक",
                "summary": "सर्कल हुक मछली के होंठ के कोने में कैसे अटकता है ताकि रिलीज़ आसान हो, और दोनों हुक से खींचने का सही तरीका।",
                "best_for": ["लेजर व लाइवबेट रिग", "बेहतर कैच-एंड-रिलीज़ सुरक्षा", "स्नैपर व किंगफिश"],
                "tips": [
                    "सर्कल हुक पर झटके से न मारें—रॉड मछली की ओर रखें और लगातार रील घुमाएँ जब तक रॉड झुक न जाए।",
                    "हुक की नोक और डंडी के बीच जगह खुली रखें; सर्कल हुक को मोटे चारे में गहरा न दबाएँ।",
                ],
                "steps": [
                    {"title": "हुक की नोक की तुलना", "description": "सर्कल हुक की नोक अंदर डंडी की ओर मुड़ी होती है; J-हुक की नोक डंडी के समानांतर सीधी होती है।"},
                    {"title": "होंठ के कोने में अटकना", "description": "मछली मुड़ते ही सर्कल हुक मुलायम ऊतकों से फिसलकर मुँह के कोने में घूमकर बैठ जाता है।"},
                    {"title": "पेट में हुक फँसने से बचाव", "description": "अंदर मुड़ी नोक के कारण छोड़ी जाने वाली मछलियों में गहरे पेट में हुक लगने का खतरा बहुत घट जाता है।"},
                    {"title": "दोनों को लगाने का तरीका अलग", "description": "सर्कल हुक पर झटका देने के बजाय लगातार रील घुमाएँ—झटके से हुक बाहर निकल सकता है।"},
                ],
                "labels": {
                    "Circle hook (inward point)": "सर्कल हुक (अंदर मुड़ी नोक)",
                    "J-hook (straight point)": "J-हुक (सीधी नोक)",
                    "Circle slides out & catches lip corner": "सर्कल हुक होंठ के कोने में अटकता है",
                    "J-hook risks gut-hooking if swallowed": "J-हुक निगलने पर अंदर फँसने का खतरा",
                    "Circle hook: wind steadily, don't jerk!": "सर्कल हुक: झटका नहीं, लगातार रील करें!",
                    "J-hook: crisp upward strike on bite": "J-हुक: काटते ही तेज़ ऊपर झटका",
                },
            },
        },
    })

    # 15. Rock & Coastal Safety
    skills.append({
        "id": "rock-coastal-safety",
        "slug": "rock-coastal-safety",
        "category_id": "care-safety",
        "status": "published",
        "sort_order": 3,
        "title": "Rock & Coastal Safety",
        "summary": "Essential NZ rock-fishing habits: watch the swell for 15 minutes, wear a lifejacket, and plan your escape.",
        "difficulty": "beginner",
        "best_for": ["Rock ledges & headlands", "Breakwaters & exposed beaches", "All coastal anglers"],
        "tips": [
            "Never turn your back on the ocean—rogue sets can arrive 10–15 minutes apart even on calm days.",
            "Wear a slimline inflatable PFD and grippy spiked/cleated rock boots rather than waders or gumboots.",
        ],
        "media_type": "vector",
        "media_url": None,
        "animation": {
            "viewBox": [320, 200],
            "steps": [
                {"duration": 2.4, "shapes": [
                    p_line([[22, 160], [104, 160], [122, 114], [190, 114], [218, 134], [298, 134]], "muted", 3.4, smooth=False),
                    p_line([[196, 128], [224, 108], [256, 128], [292, 112]], "accent", 3.0, animate="draw", delay=0.1, span=0.8),
                    p_label(160, 48, "Watch the swell for 15 minutes first", "accent"),
                    p_label(144, 96, "Check wet rock height", "muted"),
                ]},
                {"duration": 2.5, "shapes": [
                    p_line([[132, 62], [188, 62], [198, 128], [170, 128], [160, 96], [150, 128], [122, 128]], "accent", 3.2, smooth=False, closed=True, fill=True, opacity=0.25, animate="pulse", delay=0.1, span=0.8),
                    p_circle(160, 44, 10, "line", 2.8),
                    p_label(160, 158, "Always wear a lifejacket & rock boots", "accent"),
                ]},
                {"duration": 2.5, "shapes": [
                    p_line([[26, 154], [96, 154], [116, 104], [196, 104], [224, 134], [296, 134]], "muted", 3.4, smooth=False),
                    p_circle(146, 82, 8, "line", 2.8),
                    p_line([[146, 90], [146, 104]], "line", 3.0),
                    p_arrow([[122, 92], [72, 136]], "accent", delay=0.2),
                    p_label(160, 48, "Plan your exit & fish with a buddy", "accent"),
                ]},
                {"duration": 2.5, "shapes": [
                    p_line([[22, 154], [96, 154], [116, 104], [196, 104], [224, 134], [296, 134]], "muted", 3.4, smooth=False),
                    p_line([[204, 118], [244, 86], [286, 118]], "danger", 3.4, animate="pulse", delay=0.1, span=0.8),
                    p_circle(146, 82, 8, "line", 2.8),
                    p_arrow([[160, 82], [202, 82]], "accent", delay=0.2),
                    p_label(160, 46, "Never turn your back on the sea", "danger"),
                ]},
            ],
        },
        "steps": [
            {"title": "Observe the swell for 15 minutes", "description": "Before stepping onto a ledge, watch for dark wet rock marks and large wave sets rolling in.", "media_url": None, "media_type": None},
            {"title": "Wear a lifejacket & proper footwear", "description": "Wear a fitted PFD/lifejacket and rock boots with grip—never heavy waders or gumboots that fill with water.", "media_url": None, "media_type": None},
            {"title": "Know your tide & exit route", "description": "Check incoming tides so water doesn't cut off your path back, fish with a mate, and tell someone your return time.", "media_url": None, "media_type": None},
            {"title": "Keep eyes on the ocean", "description": "Never turn your back on the waves, and keep tackle lightweight enough to step back quickly.", "media_url": None, "media_type": None},
        ],
        "translations": {
            "zh-Hans": {
                "title": "矶钓与海岸安全",
                "summary": "新西兰矶钓保命守则：先观察浪况 15 分钟、全程穿救生衣、提前看好退路。",
                "best_for": ["礁石平台与岬角", "防波堤与风浪海滩", "所有海岸钓鱼人"],
                "tips": [
                    "永远不要背对大海——即使风平浪静的天气，每隔 10–15 分钟仍可能出现大组疯狗浪。",
                    "穿贴身充气救生衣和防滑钉底矶钓鞋，切勿穿易进水下沉的高筒水鞋或胶靴。",
                ],
                "steps": [
                    {"title": "先观察涌浪 15 分钟", "description": "踏上礁石前先观察湿润深色岩石高度，等待几组大浪确认最大上水线。"},
                    {"title": "穿救生衣与防滑矶钓鞋", "description": "全程穿着合身救生衣与防滑鞋，绝不穿兜水的涉水裤或长筒雨靴。"},
                    {"title": "看好涨潮与撤离路线", "description": "确认涨潮不会切断退路，尽量结伴同行并告知亲友预计返回时间。"},
                    {"title": "时刻面对大海", "description": "绝不背对海浪，钓具精简轻便以便随时向后高处撤离。"},
                ],
                "labels": {
                    "Watch the swell for 15 minutes first": "先观察海浪 15 分钟",
                    "Check wet rock height": "留意礁石湿痕高度",
                    "Always wear a lifejacket & rock boots": "务必穿救生衣与防滑鞋",
                    "Plan your exit & fish with a buddy": "看好退路、结伴出钓",
                    "Never turn your back on the sea": "切勿背对大海",
                },
            },
            "zh-Hant": {
                "title": "磯釣與海岸安全",
                "summary": "紐西蘭磯釣保命守則：先觀察浪況 15 分鐘、全程穿救生衣、提前看好退路。",
                "best_for": ["礁石平台與岬角", "防波堤與風浪海灘", "所有海岸釣魚人"],
                "tips": [
                    "永遠不要背對大海——即使風平浪靜的天氣，每隔 10–15 分鐘仍可能出現大組瘋狗浪。",
                    "穿貼身充氣救生衣和防滑釘底磯釣鞋，切勿穿易進水下沉的高筒水鞋或膠靴。",
                ],
                "steps": [
                    {"title": "先觀察湧浪 15 分鐘", "description": "踏上礁石前先觀察濕潤深色岩石高度，等待幾組大浪確認最大上水線。"},
                    {"title": "穿救生衣與防滑磯釣鞋", "description": "全程穿著合身救生衣與防滑鞋，絕不穿兜水的涉水褲或長筒雨靴。"},
                    {"title": "看好漲潮與撤離路線", "description": "確認漲潮不會切斷退路，盡量結伴同行並告知親友預計返回時間。"},
                    {"title": "時刻面對大海", "description": "絕不背對海浪，釣具精簡輕便以便隨時向後高處撤離。"},
                ],
                "labels": {
                    "Watch the swell for 15 minutes first": "先觀察海浪 15 分鐘",
                    "Check wet rock height": "留意礁石濕痕高度",
                    "Always wear a lifejacket & rock boots": "務必穿救生衣與防滑鞋",
                    "Plan your exit & fish with a buddy": "看好退路、結伴出釣",
                    "Never turn your back on the sea": "切勿背對大海",
                },
            },
            "ko": {
                "title": "갯바위 및 해안 안전 수칙",
                "summary": "뉴질랜드 갯바위 낚시 필수 습관: 15분간 너울 관찰, 구명조끼 착용, 대피로 확보.",
                "best_for": ["갯바위 및 곶 지형", "방파제와 파도치는 해변", "모든 연안 낚시인"],
                "tips": [
                    "절대 바다를 등지지 마세요. 잔잔해 보이는 날에도 10~15분 간격으로 큰 너울(세트 파도)이 밀려옵니다.",
                    "물이 차서 가라앉는 웨이더나 장화 대신 구명조끼와 스파이크 갯바위 신발을 착용하세요.",
                ],
                "steps": [
                    {"title": "15분간 너울 관찰하기", "description": "갯바위에 내려서기 전에 물에 젖은 바위 높이를 보고 큰 파도 주기를 확인하세요."},
                    {"title": "구명조끼와 안전화 착용", "description": "항상 몸에 맞는 구명조끼와 미끄럼 방지 갯바위 신발을 착용하세요."},
                    {"title": "물때와 탈출로 확인", "description": "들물에 돌아갈 길이 잠기지 않는지 확인하고, 동행과 함께하며 귀가 예정 시간을 알리세요."},
                    {"title": "항상 바다를 주시하기", "description": "파도에 등을 돌리지 말고 언제든 뒤로 물러날 수 있게 장비를 가볍게 유지하세요."},
                ],
                "labels": {
                    "Watch the swell for 15 minutes first": "15분간 너울 먼저 관찰",
                    "Check wet rock height": "젖은 바위 높이 확인",
                    "Always wear a lifejacket & rock boots": "구명조끼와 갯바위화 필수 착용",
                    "Plan your exit & fish with a buddy": "대피로 확보 및 동행 출조",
                    "Never turn your back on the sea": "절대 바다에 등 돌리지 말기",
                },
            },
            "hi": {
                "title": "चट्टान व तटीय सुरक्षा",
                "summary": "NZ रॉक-फिशिंग की ज़रूरी आदतें: पहले 15 मिनट लहरें देखें, लाइफजैकेट पहनें और निकास रास्ता तय रखें।",
                "best_for": ["चट्टानी किनारे और हेडलैंड", "ब्रेकवॉटर व खुले बीच", "सभी तटीय एंगलर"],
                "tips": [
                    "समुद्र की ओर कभी पीठ न करें—शांत दिन में भी 10–15 मिनट के अंतर से अचानक बड़ी लहरें आ सकती हैं।",
                    "भारी वेडर्स या गमबूट के बजाय लाइफजैकेट और मजबूत ग्रिप वाले रॉक बूट पहनें।",
                ],
                "steps": [
                    {"title": "15 मिनट लहरें देखें", "description": "चट्टान पर उतरने से पहले गीली चट्टान के निशान और बड़ी लहरों के सेट को ध्यान से देखें।"},
                    {"title": "लाइफजैकेट व ग्रिप वाले जूते", "description": "हमेशा फिटेड PFD/लाइफजैकेट और ग्रिप वाले जूते पहनें—पानी भरने वाले गमबूट न पहनें।"},
                    {"title": "ज्वार और निकास मार्ग जानें", "description": "बढ़ते ज्वार की जाँच करें ताकि वापसी का रास्ता न कटे, साथी के साथ जाएँ और लौटने का समय बताकर जाएँ।"},
                    {"title": "समुद्र पर नज़र बनाए रखें", "description": "लहरों की तरफ पीठ कभी न करें और सामान हल्का रखें ताकि तुरंत पीछे हट सकें।"},
                ],
                "labels": {
                    "Watch the swell for 15 minutes first": "पहले 15 मिनट लहरें देखें",
                    "Check wet rock height": "गीली चट्टान की ऊँचाई जाँचें",
                    "Always wear a lifejacket & rock boots": "हमेशा लाइफजैकेट व रॉक बूट पहनें",
                    "Plan your exit & fish with a buddy": "वापसी का रास्ता रखें व साथी संग चलें",
                    "Never turn your back on the sea": "समुद्र की ओर पीठ कभी न करें",
                },
            },
        },
    })

    # 16. Handling Spiny & Sharp Fish
    skills.append({
        "id": "handling-spiny-sharp-fish",
        "slug": "handling-spiny-sharp-fish",
        "category_id": "care-safety",
        "status": "published",
        "sort_order": 4,
        "title": "Handling Spiny & Sharp Fish",
        "summary": "Avoid cuts and stings from NZ snapper spines, barracouta teeth, scorpionfish, and stingrays.",
        "difficulty": "beginner",
        "best_for": ["Snapper gill plates & dorsal spines", "Barracouta & gemfish teeth", "Scorpionfish & stingrays"],
        "tips": [
            "Keep long-nose pliers or a hook disgorger within reach—never put fingers near barracouta or shark teeth.",
            "For stingrays and eagle rays, leave them in the water and cut the trace safely without lifting them aboard.",
        ],
        "media_type": "vector",
        "media_url": None,
        "animation": {
            "viewBox": [320, 200],
            "steps": [
                {"duration": 2.4, "shapes": [
                    p_fish(162, 108, 1.35, color="line"),
                    p_circle(160, 62, 14, "danger", 2.4, dashed=True, animate="pulse", delay=0.1, span=0.8),
                    p_circle(124, 106, 12, "danger", 2.4, dashed=True, animate="pulse", delay=0.2, span=0.8),
                    p_label(162, 36, "Watch dorsal spines & sharp gill plates", "danger"),
                ]},
                {"duration": 2.5, "shapes": [
                    p_fish(162, 108, 1.35, color="line"),
                    p_line([[144, 62], [182, 64], [202, 74]], "accent", 3.4, animate="draw", delay=0.15, span=0.7),
                    p_arrow([[132, 68], [198, 72]], "accent", delay=0.35),
                    p_label(164, 168, "Slide wet cloth head-to-tail to fold spines", "accent"),
                ]},
                {"duration": 2.5, "shapes": [
                    p_fish(166, 108, 1.35, color="line"),
                    p_hook(106, 114, 0.72, color="metal"),
                    p_line([[44, 96], [102, 112]], "metal", 3.2, smooth=False),
                    p_line([[44, 124], [102, 112]], "metal", 3.2, smooth=False),
                    p_label(164, 168, "Keep fingers clear — use long pliers", "accent"),
                ]},
                {"duration": 2.5, "shapes": [
                    p_line([[24, 92], [86, 86], [150, 94], [220, 86], [296, 92]], "accent", 2.2, dashed=True),
                    p_line([[124, 128], [154, 112], [184, 128], [154, 144]], "line", 3.2, closed=True, fill=True, opacity=0.2),
                    p_line([[184, 128], [244, 134]], "danger", 3.0),
                    p_line([[56, 128], [122, 128]], "leader", 3.0),
                    p_line([[94, 114], [102, 142]], "danger", 2.8, smooth=False, animate="pulse", delay=0.15, span=0.7),
                    p_label(164, 168, "Cut trace on rays & sharks at boat side", "danger"),
                ]},
            ],
        },
        "steps": [
            {"title": "Spot the sharp zones", "description": "Watch dorsal spines, anal spines, sharp snapper gill covers, and venomous spines on scorpionfish or dogfish.", "media_url": None, "media_type": None},
            {"title": "Stroke spines flat from head to tail", "description": "Hold the fish gently in a wet towel, sliding your hand backward from head to tail so dorsal spines lie flat.", "media_url": None, "media_type": None},
            {"title": "Use long-nose pliers", "description": "Use pliers or a T-bar disgorger on toothy species like barracouta, kahawai, and blue cod.", "media_url": None, "media_type": None},
            {"title": "Unhook rays & sharks in the water", "description": "Never haul a stingray onto the boat—stay clear of the tail barb and cut the trace close while it stays beside the boat.", "media_url": None, "media_type": None},
        ],
        "translations": {
            "zh-Hans": {
                "title": "安全拿取带刺与利齿鱼",
                "summary": "避免被新西兰真鲷鳃盖骨刺、梭鱼利齿、蝎子鱼毒刺以及魔鬼鱼尾刺划伤扎伤。",
                "best_for": ["真鲷锋利鳃盖与背鳍刺", "梭鱼与带鱼类利齿", "蝎子鱼与魔鬼鱼"],
                "tips": [
                    "随身备好长嘴路亚钳或摘钩器——绝不要把手伸向梭鱼（Barracouta）或鲨鱼嘴边。",
                    "钓到魔鬼鱼或鹰鳐时让它留在水中，在船边剪断子线即可，不要拉上船。",
                ],
                "steps": [
                    {"title": "认清危险部位", "description": "留意背鳍硬刺、臀鳍刺、真鲷锋利的鳃盖边缘，以及蝎子鱼与狗鲨的毒棘。"},
                    {"title": "从头向尾顺抚压平鱼刺", "description": "用湿毛巾从鱼头向鱼尾方向轻抚包住，让背鳍硬刺向后伏平再握稳。"},
                    {"title": "用长嘴钳摘钩", "description": "面对梭鱼、蓝鳕等利齿鱼种务必使用长嘴路亚钳或退钩器。"},
                    {"title": "魔鬼鱼与鲨鱼在水中剪线放生", "description": "切勿把魔鬼鱼拉上甲板——避开尾刺，直接在船边水面剪断子线放走。"},
                ],
                "labels": {
                    "Watch dorsal spines & sharp gill plates": "小心背刺与锋利鳃盖",
                    "Slide wet cloth head-to-tail to fold spines": "湿布从头向尾压平鱼刺",
                    "Keep fingers clear — use long pliers": "手指远离鱼嘴——使用长钳",
                    "Cut trace on rays & sharks at boat side": "魔鬼鱼与鲨鱼在船边水里剪线",
                },
            },
            "zh-Hant": {
                "title": "安全拿取帶刺與利齒魚",
                "summary": "避免被紐西蘭真鯛鰓蓋骨刺、梭魚利齒、蠍子魚毒刺以及魟魚尾刺劃傷扎傷。",
                "best_for": ["真鯛鋒利鰓蓋與背鰭刺", "梭魚與帶魚類利齒", "蠍子魚與魟魚"],
                "tips": [
                    "隨身備好長嘴路亞鉗或摘鉤器——絕不要把手伸向梭魚（Barracouta）或鯊魚嘴邊。",
                    "釣到魟魚或鷹鰩時讓牠留在水中，在船邊剪斷子線即可，不要拉上船。",
                ],
                "steps": [
                    {"title": "認清危險部位", "description": "留意背鰭硬刺、臀鰭刺、真鯛鋒利的鰓蓋邊緣，以及蠍子魚與狗鯊的毒棘。"},
                    {"title": "從頭向尾順撫壓平魚刺", "description": "用濕毛巾從魚頭向魚尾方向輕撫包住，讓背鰭硬刺向後伏平再握穩。"},
                    {"title": "用長嘴鉗摘鉤", "description": "面對梭魚、藍鱈等利齒魚種務必使用長嘴路亞鉗或退鉤器。"},
                    {"title": "魟魚與鯊魚在水中剪線放生", "description": "切勿把魟魚拉上甲板——避開尾刺，直接在船邊水面剪斷子線放走。"},
                ],
                "labels": {
                    "Watch dorsal spines & sharp gill plates": "小心背刺與鋒利鰓蓋",
                    "Slide wet cloth head-to-tail to fold spines": "濕布從頭向尾壓平魚刺",
                    "Keep fingers clear — use long pliers": "手指遠離魚嘴——使用長鉗",
                    "Cut trace on rays & sharks at boat side": "魟魚與鯊魚在船邊水裡剪線",
                },
            },
            "ko": {
                "title": "가시와 날카로운 이빨 어종 다루기",
                "summary": "스내퍼 아가미·등가시, 바라쿠타 이빨, 쏨뱅이류 독가시, 가오리 독침에 다치지 않도록 안전하게 다룹니다.",
                "best_for": ["스내퍼 아가미판과 등가시", "바라쿠타·갈치류 이빨", "독가시 어종과 가오리"],
                "tips": [
                    "항상 롱노즈 플라이어나 바늘빼기를 가까이 두세요. 바라쿠타나 상어 입 근처에는 절대 손을 넣지 마세요.",
                    "가오리는 절대 배 위로 끌어올리지 말고 물속에서 배 옆에 둔 채 목줄을 잘라 돌려보내세요.",
                ],
                "steps": [
                    {"title": "위험한 부위 파악하기", "description": "등지느러미 가시, 뒷지느러미 가시, 날카로운 스내퍼 아가미 뚜껑, 쏨뱅이류 독가시를 주의하세요."},
                    {"title": "머리에서 꼬리 쪽으로 쓸어 가시 눕히기", "description": "젖은 수건을 이용해 머리에서 꼬리 방향으로 쓸어내려 등가시가 눕도록 한 뒤 잡습니다."},
                    {"title": "긴 플라이어 사용하기", "description": "바라쿠타나 블루코드처럼 이빨이 날카로운 어종은 반드시 긴 플라이어나 디고저로 바늘을 빼세요."},
                    {"title": "가오리·상어는 물속에서 줄 자르기", "description": "가오리를 배에 올리지 말고 꼬리 독침을 피해 배 옆 물속에서 최대한 바짝 목줄을 자릅니다."},
                ],
                "labels": {
                    "Watch dorsal spines & sharp gill plates": "등가시와 날카로운 아가미 주의",
                    "Slide wet cloth head-to-tail to fold spines": "젖은 수건으로 머리→꼬리 쓸어 가시 눕히기",
                    "Keep fingers clear — use long pliers": "손가락 주의 — 긴 플라이어 사용",
                    "Cut trace on rays & sharks at boat side": "가오리·상어는 배 옆 물에서 줄 절단",
                },
            },
            "hi": {
                "title": "काँटेदार व तेज़ दाँत वाली मछली संभालना",
                "summary": "NZ स्नैपर के काँटों, बैराकूटा के दाँतों, स्कॉर्पियनफ़िश और स्टिंगरे के डंक से बचाव।",
                "best_for": ["स्नैपर गिल प्लेट व पीठ के काँटे", "बैराकूटा व जेमफ़िश के दाँत", "स्कॉर्पियनफ़िश व स्टिंगरे"],
                "tips": [
                    "लॉन्ग-नोज़ प्लायर्स पास रखें—बैराकूटा या शार्क के दाँतों के पास कभी उँगलियाँ न ले जाएँ।",
                    "स्टिंगरे को कभी नाव पर न चढ़ाएँ—उन्हें पानी में रखकर सुरक्षित रूप से ट्रेस काट दें।",
                ],
                "steps": [
                    {"title": "तीखे हिस्सों को पहचानें", "description": "पीठ व नीचे के काँटे, स्नैपर के तेज़ गलफड़े और स्कॉर्पियनफ़िश या डॉगफ़िश के ज़हरीले काँटों से सावधान रहें।"},
                    {"title": "सिर से पूँछ की ओर काँटे दबाएँ", "description": "गीले तौलिए में मछली पकड़ते हुए हाथ सिर से पूँछ की ओर फिसलाएँ ताकि पीठ के काँटे दब जाएँ।"},
                    {"title": "लंबे प्लायर्स का उपयोग करें", "description": "बैराकूटा, काहावाई और ब्लू कॉड जैसी तेज़ दाँत वाली मछलियों पर प्लायर्स या डिसगॉर्जर इस्तेमाल करें।"},
                    {"title": "रे व शार्क को पानी में छोड़ें", "description": "स्टिंगरे को कभी नाव पर न उठाएँ—पूँछ के डंक से दूर रहें और नाव के पास पानी में ही ट्रेस काट दें।"},
                ],
                "labels": {
                    "Watch dorsal spines & sharp gill plates": "पीठ के काँटे व तेज़ गलफड़ों से बचें",
                    "Slide wet cloth head-to-tail to fold spines": "गीले कपड़े से सिर से पूँछ तक काँटे दबाएँ",
                    "Keep fingers clear — use long pliers": "उँगलियाँ दूर रखें — लंबे प्लायर्स लें",
                    "Cut trace on rays & sharks at boat side": "रे व शार्क का ट्रेस नाव के पास पानी में काटें",
                },
            },
        },
    })

    return {
        "version": "1",
        "updated_at": UPDATED_AT,
        "categories": CATEGORIES,
        "skills": skills,
    }


def validate_catalog(catalog: dict) -> list[str]:
    errors = []
    categories = catalog.get("categories", [])
    skills = catalog.get("skills", [])
    cat_ids = set()
    cat_slugs = set()
    for c in categories:
        cid = c.get("id", "")
        slug = c.get("slug", "")
        if not cid or cid in cat_ids:
            errors.append(f"Duplicate/empty category id: {cid!r}")
        if not SLUG_RE.match(slug) or slug in cat_slugs:
            errors.append(f"Invalid/duplicate category slug: {slug!r}")
        cat_ids.add(cid)
        cat_slugs.add(slug)
        tr = c.get("translations", {})
        for lang in LANGS:
            if not isinstance(tr.get(lang, {}).get("name"), str) or not tr[lang]["name"].strip():
                errors.append(f"Category {cid} missing {lang} name")

    seen_ids = set()
    seen_slugs = set()
    for s in skills:
        sid = s.get("id", "")
        slug = s.get("slug", "")
        if not sid or sid in seen_ids:
            errors.append(f"Duplicate/empty skill id: {sid!r}")
        if not SLUG_RE.match(slug) or slug in seen_slugs:
            errors.append(f"Invalid/duplicate skill slug: {slug!r}")
        seen_ids.add(sid)
        seen_slugs.add(slug)
        if s.get("category_id") not in cat_ids:
            errors.append(f"Skill {sid} unknown category {s.get('category_id')!r}")
        if s.get("difficulty") not in VALID_DIFFICULTIES:
            errors.append(f"Skill {sid} invalid difficulty")
        if s.get("media_type") not in VALID_MEDIA_TYPES:
            errors.append(f"Skill {sid} invalid media_type")
        steps = s.get("steps", [])
        if not steps:
            errors.append(f"Skill {sid} has no steps")
        labels = set()
        if s.get("media_type") == "vector":
            anim = s.get("animation") or {}
            anim_steps = anim.get("steps", [])
            if len(anim_steps) != len(steps):
                errors.append(f"Skill {sid}: animation steps ({len(anim_steps)}) != steps ({len(steps)})")
            for idx, astep in enumerate(anim_steps):
                for shape in astep.get("shapes", []):
                    kind = shape.get("kind")
                    if kind not in VALID_SHAPE_KINDS:
                        errors.append(f"Skill {sid} step {idx} bad shape kind {kind!r}")
                    if "color" in shape and shape["color"] not in VALID_COLORS:
                        errors.append(f"Skill {sid} step {idx} bad color {shape['color']!r}")
                    if "animate" in shape and shape["animate"] not in VALID_ANIMS:
                        errors.append(f"Skill {sid} step {idx} bad animate {shape['animate']!r}")
                    if kind == "label":
                        labels.add(shape.get("text", ""))
        tr = s.get("translations", {})
        for lang in LANGS:
            t = tr.get(lang, {})
            for field in ("title", "summary"):
                if not isinstance(t.get(field), str) or not t[field].strip():
                    errors.append(f"Skill {sid} missing {lang}.{field}")
            if len(t.get("steps", [])) != len(steps):
                errors.append(f"Skill {sid} {lang}.steps count mismatch")
            if len(t.get("best_for", [])) != len(s.get("best_for", [])):
                errors.append(f"Skill {sid} {lang}.best_for count mismatch")
            if len(t.get("tips", [])) != len(s.get("tips", [])):
                errors.append(f"Skill {sid} {lang}.tips count mismatch")
            t_labels = t.get("labels", {})
            for lbl in labels:
                if lbl and not isinstance(t_labels.get(lbl), str):
                    errors.append(f"Skill {sid} missing {lang} label translation for {lbl!r}")
    return errors


def main(argv: list[str]) -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true", help="Validate and verify all copied files match")
    args = parser.parse_args(argv)

    catalog = build_skills()
    errors = validate_catalog(catalog)
    if errors:
        for e in errors:
            print("ERROR:", e, file=sys.stderr)
        return 1

    rendered = json.dumps(catalog, ensure_ascii=False, indent=2) + "\n"
    if args.check:
        for path in TARGETS:
            if not path.exists():
                print(f"MISSING: {path}", file=sys.stderr)
                return 1
            if path.read_text(encoding="utf-8") != rendered:
                print(f"OUT OF SYNC: {path}", file=sys.stderr)
                return 1
        print(f"OK: {len(catalog['categories'])} categories, {len(catalog['skills'])} skills verified across {len(TARGETS)} targets.")
        return 0

    for path in TARGETS:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(rendered, encoding="utf-8")
    print(f"Generated {len(catalog['categories'])} categories, {len(catalog['skills'])} skills -> {len(TARGETS)} targets.")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
