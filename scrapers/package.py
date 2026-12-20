"""
We combine the data from the Fireroad API and the data we scrape from the
catalog, into the format specified by src/lib/rawClass.ts.

Functions:
    load_json_data(json_path)
    merge_data(datasets, keys_to_keep)
    get_include(include_dirs)
    run()
"""

from __future__ import annotations

import datetime
import json
import os
import os.path
import sys
from collections.abc import Iterable
from typing import Any

from scrapers.pe import get_pe_quarters
from scrapers.utils import get_term_info

if sys.version_info >= (3, 11):
    import tomllib
else:
    import tomli as tomllib


package_dir = os.path.dirname(__file__)


def load_json_data(json_path: str) -> Any:
    """
    Loads data from the provided file

    Args:
        json_path (str): The file to load from

    Returns:
        Any: The data contained within the file
    """
    json_path = os.path.join(package_dir, json_path)
    with open(json_path, mode="r", encoding="utf-8") as json_file:
        return json.load(json_file)


def load_toml_data(toml_path: str) -> dict[str, Any]:
    """
    Loads data from the provided TOML file, or directory that consists exclusively of
    TOML files

    Args:
        toml_path (str): The file or directory to load from

    Returns:
        dict[str, Any]: The data contained within the directory
    """
    toml_path = os.path.join(package_dir, toml_path)

    if os.path.isfile(toml_path):
        with open(toml_path, "rb") as toml_file:
            return tomllib.load(toml_file)
    elif os.path.isdir(toml_path):
        # If the path is a directory, we load all TOML files in it
        out = {}
        with os.scandir(toml_path) as entries:
            for entry in entries:
                if entry.is_file() and entry.name.endswith(".toml"):
                    with open(entry.path, "rb") as toml_file:
                        out.update(tomllib.load(toml_file))
        return out
    else:
        # Neither a file nor a directory exists as this path, so we return an empty dict
        return {}


def merge_data(
    datasets: Iterable[dict[Any, dict[str, Any]]], keys_to_keep: Iterable[str]
) -> dict[Any, dict[str, Any]]:
    """
    Combines the provided datasets, retaining only keys from keys_to_keep.

    .. note::
        Later datasets will override earlier ones

    Args:
        datasets (Iterable[dict[Any, dict[str, Any]]]):
        keys_to_keep (Iterable[str]): The keys to retain in the output

    Returns:
        dict[Any, dict[str, Any]]: The combined data
    """
    result: dict[str, dict[str, Any]] = {k: {} for k in keys_to_keep}
    for key in keys_to_keep:
        for dataset in datasets:
            if key in dataset:
                result[key].update(dataset[key])
    return result


def get_include(overrides: dict[str, dict[str, Any]]) -> set[str]:
    """
    For the dictionary of classes, check if the key "include" is
    present and if it is True. If so, add class to the resulting set.

    Args:
        overrides (dict[str: Any]): List of override classes from files.

    Returns:
        set[str]: The set of classes to include
    """

    classes = set()

    for override_class, override_vals in overrides.items():
        if override_vals.get("include", False):
            classes.add(override_class)

    return classes


# pylint: disable=too-many-locals
def run() -> None:
    """
    The main entry point.

    Takes data from fireroad.json, catalog.json, cim.json, locations.json,
    and overrides.toml.d, merges them, and outputs latest.json and latestPresem.json.

    There are no arguments and no return value.
    """

    sem_types = ("presem", "sem")  # presem = summer/IAP, sem = fall/spring

    catalog = load_json_data("catalog.json")
    cim = load_json_data("cim.json")
    locations = load_json_data("locations.json")
    overrides_all = load_toml_data("overrides.toml.d")

    now = datetime.datetime.now(tz=datetime.timezone.utc).strftime("%Y-%m-%d %H:%M")
    empty_terms = []

    for sem in sem_types:
        fireroad_sem = load_json_data(f"fireroad-{sem}.json")
        overrides_sem = load_toml_data(os.path.join("overrides.toml.d", sem))

        # The key needs to be in BOTH fireroad and catalog to make it:
        # If it's not in Fireroad, it's not offered in this semester (fall, etc.).
        # If it's not in catalog, it's not offered this year.
        courses = merge_data(
            datasets=[fireroad_sem, catalog, cim, overrides_all, overrides_sem],
            keys_to_keep=(set(fireroad_sem) & set(catalog))
            | get_include(overrides_all)
            | get_include(overrides_sem),
        )

        term_info = get_term_info(sem)
        url_name = term_info["urlName"]

        pe_data = {}
        for quarter in get_pe_quarters(url_name):
            pe_file = f"pe-q{quarter}.json"
            pe_overrides_file = os.path.join("pe", f"pe-q{quarter}-overrides.toml")
            if os.path.isfile(os.path.join(package_dir, pe_file)):
                quarter_data = load_json_data(pe_file)
                quarter_overrides = load_toml_data(pe_overrides_file)
                pe_data[quarter] = merge_data(
                    datasets=[quarter_data, quarter_overrides],
                    keys_to_keep=set(quarter_data),
                )

        print(f"{url_name}: got {len(courses)} courses")
        if not fireroad_sem or not catalog:
            empty_terms.append(url_name)
            continue

        file_name = f"latest{'' if sem == 'sem' else 'Presem'}.json"
        with open(
            os.path.join(package_dir, f"../public/{file_name}"),
            mode="w",
            encoding="utf-8",
        ) as file:
            json.dump(
                {
                    "termInfo": term_info,
                    "lastUpdated": now,
                    "classes": courses,
                    "pe": pe_data,
                    "locations": locations,
                },
                file,
                separators=(",", ":"),
            )

    if empty_terms:
        sys.exit(f"No courses for {', '.join(empty_terms)}.")


if __name__ == "__main__":
    run()
