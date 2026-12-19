"""
Fetches information about the locations of MIT buildings from the "MIT Building
Access Points" ArcGIS feature layer published by MIT Facilities
(more info: <https://maps-fisgis.hub.arcgis.com/>).

This is written to the file locations.json, in the following format:
.. code-block:: json
    {
        "56": {
            "number": "56",
            "x": 766928.3517173745,
            "y": 2956695.64603492
        }
    }

The x and y values, in the Massachusetts Mainland projection, are given by the
average of the locations of the building access points (entrances).

Functions:
    get_raw_data()
    convert_data(rows)
    run()
"""

from __future__ import annotations

import json
import os
import statistics
from functools import lru_cache
from http.client import HTTPException
from typing import TypedDict
from urllib.parse import urlencode
from urllib.request import urlopen

# pylint: disable=line-too-long
LAYER_URL = "https://services5.arcgis.com/FXrk7QY7CN707pF1/arcgis/rest/services/MIT_Building_Access_Points/FeatureServer/99"
LOCATIONS_URL = (
    LAYER_URL
    + "/query?"
    + urlencode(
        {
            "where": "1=1",
            "outFields": "FACILITY",
            "returnGeometry": "true",
            "outSR": "2249",
            "f": "json",
        }
    )
)


class AccessPoint(TypedDict):
    """
    A building access point (entrance) fetched from ArcGIS.
    """

    FACILITY: str
    x: str
    y: str


class BuildingInfo(TypedDict):
    """
    Information about a building, in the format expected by the frontend (see raw.ts)
    """

    number: str
    x: float
    y: float


@lru_cache(maxsize=None)
def get_raw_data() -> list[AccessPoint]:
    """
    Fetches the building access points from the MIT Facilities ArcGIS layer.

    Returns:
        list[AccessPoint]: The access points.

    Raises:
        OSError: If the request fails or times out.
        ValueError: If the response is not valid JSON or is an ArcGIS error.
    """
    with urlopen(LOCATIONS_URL, timeout=30) as response:
        data = json.load(response)

    if "error" in data:
        raise ValueError(f"ArcGIS error: {data['error']}")
    if data.get("exceededTransferLimit"):
        raise ValueError("ArcGIS response was truncated")

    rows: list[AccessPoint] = []
    for feature in data["features"]:
        facility = str(feature["attributes"].get("FACILITY") or "").strip()
        if facility and feature.get("geometry"):
            rows.append(
                {
                    "FACILITY": facility,
                    "x": str(feature["geometry"]["x"]),
                    "y": str(feature["geometry"]["y"]),
                }
            )
    return rows


def convert_data(rows: list[AccessPoint]) -> dict[str, BuildingInfo]:
    """
    Converts the access points to a dict mapping building numbers to BuildingInfo
    objects. Each BuildingInfo object contains the average of the latitudes and
    longitudes of the access points corresponding to that building.

    Args:
        rows (list[AccessPoint]): The access points fetched from ArcGIS.

    Returns:
        dict[str, BuildingInfo]: A dictionary mapping building numbers to BuildingInfo objects.
    """
    out: dict[str, BuildingInfo] = {}
    buildings = {row["FACILITY"] for row in rows}

    for building in buildings:
        xs, ys = zip(
            *(
                (float(row["x"]), float(row["y"]))
                for row in rows
                if row["FACILITY"] == building
            )
        )
        x = statistics.mean(xs)
        y = statistics.mean(ys)
        out[building] = {
            "number": building,
            "x": x,
            "y": y,
        }

    return out


def run():
    """
    The main entry point. All data are written to `locations.json`.
    """
    fname = os.path.join(os.path.dirname(__file__), "locations.json")

    try:
        rows = get_raw_data()
    except (OSError, HTTPException, ValueError, KeyError) as e:
        print(f"Unable to scrape locations data: {e}")
        if not os.path.exists(fname):
            with open(fname, "w", encoding="utf-8") as location_file:
                json.dump({}, location_file)
        return

    locations = convert_data(rows)

    with open(fname, "w", encoding="utf-8") as locations_file:
        json.dump(locations, locations_file)

    print(f"Processed location data for {len(locations)} buildings")


if __name__ == "__main__":
    run()
