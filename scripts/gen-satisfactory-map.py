#!/usr/bin/env python3
"""
Generate the Satisfactory 1.0 (MASSAGE-2(A-B)b) raster tile pyramid and
resource node dataset for Tint's standalone Satisfactory interactive map demo.

Sources:
- Base map (5000x5000): https://satisfactory.wiki.gg/images/Map.jpg?e41e89
- Resource nodes, Drop Pods & Somersloops:
  https://static.satisfactory-calculator.com/data/json/mapData/en-Stable.json
- World bounds (SCIM GameMap.js, converted from cm to in-game meters ÷ 100):
  West  = -3246.98832031 m, East  = 4253.01832031 m
  North = -3750.0 m,        South = 3750.0 m (y_axis: "down")
"""
import json
import os
import subprocess
import tempfile
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "public" / "satisfactory-reference"
MAP_URL = "https://satisfactory.wiki.gg/images/Map.jpg?e41e89"
DATA_URL = "https://static.satisfactory-calculator.com/data/json/mapData/en-Stable.json"

WEST = -3246.98832031
EAST = 4253.01832031
NORTH = -3750.0
SOUTH = 3750.0
SPAN_X = EAST - WEST
SPAN_Y = SOUTH - NORTH

RESOURCE_META = {
    "Desc_OreIron_C": ("Iron Ore", "Fe", "#7c8594", "ores_basic"),
    "Desc_OreCopper_C": ("Copper Ore", "Cu", "#c86d3b", "ores_basic"),
    "Desc_Stone_C": ("Limestone", "Ls", "#a89f8d", "ores_basic"),
    "Desc_Coal_C": ("Coal", "C", "#3f444e", "energy"),
    "Desc_OreGold_C": ("Caterium Ore", "Ca", "#d4a017", "ores_advanced"),
    "Desc_LiquidOil_C": ("Crude Oil", "Oil", "#1e293b", "energy"),
    "Desc_RawQuartz_C": ("Raw Quartz", "Qz", "#d973a5", "ores_advanced"),
    "Desc_Sulfur_C": ("Sulfur", "S", "#c5b327", "ores_advanced"),
    "Desc_OreBauxite_C": ("Bauxite", "Bx", "#b5493a", "ores_advanced"),
    "Desc_OreUranium_C": ("Uranium", "U", "#4d9a34", "energy"),
    "Desc_SAM_C": ("SAM", "SAM", "#7c3aed", "ores_advanced"),
    "Desc_Geyser_C": ("Geyser", "Gy", "#0891b2", "energy"),
}

PURITY_MAP = {
    "RP_Inpure": "impure",
    "RP_Impure": "impure",
    "RP_Normal": "normal",
    "RP_Pure": "pure",
}

SPAWN_NAMES = [
    ("Grass Fields", "Beginner-friendly rolling plains in the south"),
    ("Rocky Desert", "Arid coastal plateau in the northwest"),
    ("Northern Forest", "Dense wooded canyons with rich pure nodes"),
    ("Dune Desert", "Expansive northeast desert suited for megabases"),
]


def download(url: str, dest: Path) -> None:
    req = urllib.request.Request(url, headers={"User-Agent": "tint-satisfactory-demo/1.0"})
    with urllib.request.urlopen(req, timeout=60) as resp:
        dest.write_bytes(resp.read())


def slice_tiles(src_img: Path, zoom: int, grid: int, tile_px: int) -> list[dict]:
    z_dir = OUT_DIR / "tiles" / str(zoom)
    z_dir.mkdir(parents=True, exist_ok=True)
    size = grid * tile_px
    pattern = str(z_dir / f"{zoom},%d.jpg")

    subprocess.run(
        [
            "magick",
            str(src_img),
            "-resize",
            f"{size}x{size}!",
            "-crop",
            f"{tile_px}x{tile_px}",
            "+repage",
            "-quality",
            "84",
            pattern,
        ],
        check=True,
    )

    # Rename sequential 0..(grid*grid-1) to {zoom},{col},{row}.jpg
    tiles: list[dict] = []
    cell_x = SPAN_X / grid
    cell_y = SPAN_Y / grid
    for idx in range(grid * grid):
        row = idx // grid
        col = idx % grid
        old_path = z_dir / f"{zoom},{idx}.jpg"
        new_name = f"{zoom},{col},{row}.jpg"
        new_path = z_dir / new_name
        if old_path.exists():
            old_path.rename(new_path)
        x0 = WEST + col * cell_x
        x1 = WEST + (col + 1) * cell_x
        y0 = NORTH + row * cell_y
        y1 = NORTH + (row + 1) * cell_y
        tiles.append(
            {
                "id": f"sat/{zoom}/{zoom},{col},{row}",
                "url": f"tiles/{zoom}/{new_name}",
                "bounds": {
                    "min": [round(x0, 4), round(y0, 4)],
                    "max": [round(x1, 4), round(y1, 4)],
                },
            }
        )
    return tiles


def build_nodes(raw: dict) -> dict:
    nodes: list[dict] = []
    seen = set()

    for tab in raw.get("options", []):
        tab_id = tab.get("tabId")
        for sub in tab.get("options", []):
            for layer in sub.get("options", []):
                layer_id = layer.get("layerId")
                markers = layer.get("markers", [])

                if tab_id == "resource_nodes":
                    for i, m in enumerate(markers):
                        res_type = m.get("type", "")
                        if res_type not in RESOURCE_META:
                            continue
                        res_name, code, color, group_layer = RESOURCE_META[res_type]
                        purity = PURITY_MAP.get(m.get("purity", ""), "normal")
                        uid = m.get("pathName") or f"{res_type}_{i}"
                        if uid in seen:
                            continue
                        seen.add(uid)
                        nodes.append(
                            {
                                "id": f"sat.node.{len(nodes) + 1}",
                                "pathName": uid,
                                "kind": "resource",
                                "layerId": group_layer,
                                "resource": res_name,
                                "code": code,
                                "purity": purity,
                                "color": color,
                                "x": round(m["x"] / 100.0, 2),
                                "y": round(m["y"] / 100.0, 2),
                                "z": round(m.get("z", 0.0) / 100.0, 2),
                                "obstructed": bool(m.get("obstructed", False)),
                            }
                        )

                elif layer_id == "hardDrives":
                    for i, m in enumerate(markers):
                        uid = m.get("pathName") or f"drop_pod_{i}"
                        if uid in seen:
                            continue
                        seen.add(uid)
                        req_parts = []
                        if m.get("power"):
                            req_parts.append(f"{m['power']} MW")
                        if m.get("itemName"):
                            qty = m.get("itemQuantity", 1)
                            req_parts.append(f"{qty}× {m['itemName']}")
                        nodes.append(
                            {
                                "id": f"sat.pod.{i + 1}",
                                "pathName": uid,
                                "kind": "drop_pod",
                                "layerId": "drop_pods",
                                "resource": "Crash Site (Hard Drive)",
                                "code": "HD",
                                "purity": "normal",
                                "color": "#ea580c",
                                "x": round(m["x"] / 100.0, 2),
                                "y": round(m["y"] / 100.0, 2),
                                "z": round(m.get("z", 0.0) / 100.0, 2),
                                "requirement": ", ".join(req_parts) if req_parts else "No unlock requirement",
                            }
                        )

                elif layer_id == "somersloops":
                    for i, m in enumerate(markers):
                        uid = m.get("pathName") or f"somersloop_{i}"
                        if uid in seen:
                            continue
                        seen.add(uid)
                        nodes.append(
                            {
                                "id": f"sat.sl.{i + 1}",
                                "pathName": uid,
                                "kind": "artifact",
                                "layerId": "artifacts",
                                "resource": "Somersloop",
                                "code": "SL",
                                "purity": "pure",
                                "color": "#c026d3",
                                "x": round(m["x"] / 100.0, 2),
                                "y": round(m["y"] / 100.0, 2),
                                "z": round(m.get("z", 0.0) / 100.0, 2),
                            }
                        )

                elif layer_id == "spawn":
                    for i, m in enumerate(markers):
                        name, desc = SPAWN_NAMES[i] if i < len(SPAWN_NAMES) else (f"Spawn Zone {i+1}", "Starting area")
                        nodes.append(
                            {
                                "id": f"sat.spawn.{i + 1}",
                                "kind": "spawn",
                                "layerId": "spawns",
                                "resource": name,
                                "code": f"S{i + 1}",
                                "purity": "normal",
                                "color": "#16a34a",
                                "x": round(m["x"] / 100.0, 2),
                                "y": round(m["y"] / 100.0, 2),
                                "z": 0,
                                "requirement": desc,
                            }
                        )

    return {
        "source": "satisfactory-calculator.com (en-Stable.json)",
        "build": raw.get("lastBuild", "1.0"),
        "frame_ref": {"id": "frame.satisfactory.massage2ab", "revision": "1"},
        "units": "meters",
        "count": len(nodes),
        "nodes": nodes,
    }


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        tmp_path = Path(tmp)
        map_jpg = tmp_path / "Map.jpg"
        data_json = tmp_path / "en-Stable.json"

        print("Downloading Satisfactory 1.0 Map.jpg (5000x5000)...")
        download(MAP_URL, map_jpg)
        print("Downloading SCIM en-Stable.json...")
        download(DATA_URL, data_json)

        print("Slicing Z2 (4x4) and Z4 (16x16) tiles...")
        z2_tiles = slice_tiles(map_jpg, zoom=2, grid=4, tile_px=256)
        z4_tiles = slice_tiles(map_jpg, zoom=4, grid=16, tile_px=256)

        raw_data = json.loads(data_json.read_text(encoding="utf-8"))
        nodes_payload = build_nodes(raw_data)

        manifest = {
            "schema_version": "1",
            "id": "source.satisfactory.massage2ab.map",
            "revision": str(raw_data.get("lastBuild", "1.0")),
            "kind": "raster_tiles",
            "frame_ref": {"id": "frame.satisfactory.massage2ab", "revision": "1"},
            "availability": "ready",
            "attribution": {
                "text": "Satisfactory Wiki (Map.jpg) & Satisfactory Calculator (SCIM 1.0 Stable node data)",
                "url": "https://satisfactory.wiki.gg/wiki/Map",
            },
            "descriptor": {
                "frame_bounds": {"min": [WEST, NORTH], "max": [EAST, SOUTH]},
                "y_axis": "down",
                "tile_pixels": 256,
                "initial_bounds": {"min": [-2600.0, -2800.0], "max": [3200.0, 2900.0]},
                "coverage_bounds": {"min": [WEST, NORTH], "max": [EAST, SOUTH]},
                "detail_view_bounds": {"min": [-1300.0, 1200.0], "max": [700.0, 3000.0]},
                "source_revision": f"SCIM-{raw_data.get('lastBuild', '1.0')}",
                "source_url": "https://satisfactory-calculator.com/en/interactive-map",
                "registration": "Unreal Engine XY (cm / 100 = in-game meters), y_axis=down",
                "tiles": z2_tiles + z4_tiles,
            },
        }

        (OUT_DIR / "reference-map.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
        (OUT_DIR / "nodes.json").write_text(json.dumps(nodes_payload), encoding="utf-8")
        print(f"Wrote {len(z2_tiles) + len(z4_tiles)} tiles and {nodes_payload['count']} nodes to {OUT_DIR}")


if __name__ == "__main__":
    main()
