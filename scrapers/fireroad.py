"""
We get most of our data from the Fireroad API.

run() scrapes this data and writes it to fireroad.json, in the raw class format
specified in src/lib/raw.ts, but missing some keys (which we pull from
catalog.py instead).

The Fireroad API is updated every few minutes, so it should always have the
schedule for the latest term.

Functions:
    parse_timeslot(day, slot, pm)
    parse_section(section)
    parse_schedule(course)
    parse_quarter_info(course)
    parse_attributes(course)
    parse_terms(course)
    parse_prereqs(course)
    get_course_data(courses, course, term)
    get_raw_data()
    run(sem_term)
"""

from __future__ import annotations

import gzip
import json
import os.path
import time
import zlib
from collections.abc import Mapping, MutableMapping
from functools import lru_cache
from http.client import HTTPException
from typing import Any, Literal, Tuple, Union
from urllib.request import Request, urlopen

from .utils import (
    GIR_REWRITE,
    MONTHS,
    Term,
    find_timeslot,
    get_term_info,
    grouper,
    url_name_to_term,
)

URL = "https://fireroad.mit.edu/courses/all?full=true"
RETRIES = 3
FETCH_ERRORS = (OSError, HTTPException, EOFError, zlib.error, ValueError)

CourseValues = Union[bool, float, int, "list[str]", str]
RawSection = Tuple["list[tuple[int, int]]", str]
ScheduleValues = Union[bool, "list[str]", "list[RawSection]"]


def parse_timeslot(day: str, slot: str, time_is_pm: bool) -> tuple[int, int]:
    """Parses a timeslot.

    Args:
        day (str): The day as a string
        slot (str): The slot as a string
        time_is_pm (bool): Whether the timeslot is in the evening

    Raises:
        AssertionError: If time_is_pm and slot disagree on whether the slot is in
            the evening, or if the start slot is later than the end slot.
        KeyError: If no matching timeslot could be found.

    Returns:
        tuple[int, int]: The parsed day and timeslot

    >>> parse_timeslot("M", "10-11.30", False)
    (8, 3)

    >>> parse_timeslot("T", "1-3 PM", True)
    (48, 4)

    >>> parse_timeslot("R", "11-2 PM", True)
    (112, 6)

    >>> parse_timeslot("W", "11-6 PM", True)
    (78, 14)

    >>> parse_timeslot("M", "8-6 PM", True)
    (4, 20)
    """
    # assert time_is_pm == slot.endswith(" PM")
    slot = slot.rstrip(" PM")

    if "-" in slot:
        start, end = slot.split("-")
        try:
            start_slot = find_timeslot(day, start, time_is_pm)
            end_slot = find_timeslot(day, end, time_is_pm)

            if start_slot > end_slot:
                raise ValueError(
                    f"Start slot {start_slot} is later than end slot {end_slot}"
                )
        # changed from KeyError to match the ValueError returned by find_timeslot
        except ValueError:
            # Maybe the start time is AM but the end time is PM
            start_slot = find_timeslot(day, start, False)
            end_slot = find_timeslot(day, end, True)
    else:
        start_slot = find_timeslot(day, slot, time_is_pm)
        # Slot is one hour long, so length is 2.
        end_slot = start_slot + 2

    assert end_slot >= start_slot

    return start_slot, end_slot - start_slot


def parse_section(section: str) -> RawSection:
    """Parses a section string.

    >>> parse_section("32-123/TR/0/11/F/0/2")
    ([(44, 2), (112, 2), (152, 2)], '32-123')

    Args:
        section (str): The section given as a string

    Returns:
        RawSection: The parsed section.
    """
    place, *infos = section.split("/")
    slots: list[tuple[int, int]] = []

    for weekdays, is_pm_int, slot in grouper(infos, 3):
        for day in weekdays:
            # saturday
            if day == "S":
                continue
            # sunday
            if day == "U":
                continue
            slots.append(parse_timeslot(day, slot, bool(int(is_pm_int))))

    return slots, place


def parse_schedule(schedule: str) -> dict[str, ScheduleValues]:
    """
    Parses the schedule string, which looks like:
    "Lecture,32-123/TR/0/11/F/0/2;Recitation,2-147/MW/0/10,2-142/MW/0/11"

    If (for some reason) a section is listed twice,
    it will only be included once in the output.

    Args:
        schedule (str): The schedule string.

    Returns:
        dict[str, ScheduleValues]: The parsed schedule
    """

    # Kinds of sections that exist.
    section_kinds = ("Lecture", "Recitation", "Lab", "Design")
    raw_sections: dict[str, list[str]] = {}

    for chunk in schedule.split(";"):
        name, *sections = chunk.split(",")

        if name[-1] == "s":  # e.g. "Lectures" instead of "Lecture"
            name = name[:-1]

        if name not in section_kinds:
            print(f"Unknown section kind: {name}")
            continue

        # The key is lowercase
        kind_sections = raw_sections.setdefault(name.lower(), [])
        for info in sections:
            if info not in kind_sections:
                kind_sections.append(info)

    result: dict[str, ScheduleValues] = {"sectionKinds": list(raw_sections)}

    for kind, sections in raw_sections.items():
        # TBA sections go last
        sections.sort(key=lambda info: info == "TBA")
        # Raw section times, e.g. T9.301-11 or TR1,F2.
        result[kind + "RawSections"] = sections

        # Section timeslots and rooms.
        kind_section_name = kind + "Sections"
        result[kind_section_name] = [
            parse_section(info) for info in sections if info != "TBA"
        ]

    # True if some schedule is not scheduled yet.
    result["tba"] = any("TBA" in sections for sections in raw_sections.values())
    return result


def decode_quarter_date(date: str) -> tuple[int, int] | None:
    """
    Decodes a quarter date into a month and day.

    Args:
        date (str): The date in the format "4/4" or "apr 4".

    Returns:
        tuple[int, int] | None: The month and day.
    """
    if "/" in date:
        month, day = date.split("/")
        return int(month), int(day)
    if " " in date:
        month, day = MONTHS[(date.split())[0]], (date.split())[1]
        return int(month), int(day)

    return None


def parse_quarter_info(
    course: Mapping[str, CourseValues], term: Term
) -> dict[str, dict[str, tuple[int, int]]]:
    """
    Parses quarter info from the course.
    If quarter information key is present, returns either start date, end date, or both.

    Can start with either 0, 1, or 2.
    e.g. "0,apr 14" meaning subject ends on Apr 14,
    or "1,4/4" meaning subject begins on 4/4,
    or "2,4/9 to 5/9" meaning subject meets from 4/9 to 5/9.

    .. note::
        dates can appear as either "4/4" or "apr 4".

    Args:
        course (Mapping[str, CourseValues]): The course object.
        term (Term): The current term (fall, IAP, spring, or summer).

    Returns:
        dict[str, dict[str, tuple[int, int]]]: The parsed quarter info.
    """

    quarter_info: str

    if any(f"quarter_information_{t.value}" in course for t in Term):
        # This course has quarter information by term, so look up the one for this term
        quarter_info = course.get(
            f"quarter_information_{term.value}", ""  # type: ignore
        )
    else:
        # Fall back to general quarter information
        quarter_info = course.get("quarter_information", "")  # type: ignore

    if quarter_info:
        quarter_info_list = quarter_info.split(",")

        if quarter_info_list[0] == "0":
            end_date = decode_quarter_date(quarter_info_list[1])
            if end_date:
                return {"quarterInfo": {"end": end_date}}

        elif quarter_info_list[0] == "1":
            start_date = decode_quarter_date(quarter_info_list[1])
            if start_date:
                return {"quarterInfo": {"start": start_date}}

        elif quarter_info_list[0] == "2" and "to" in quarter_info_list[1]:
            dates = quarter_info_list[1].split(" to ")
            start_date = decode_quarter_date(dates[0])
            end_date = decode_quarter_date(dates[1])
            if start_date and end_date:
                return {"quarterInfo": {"start": start_date, "end": end_date}}

    return {}


def parse_attributes(
    course: Mapping[str, CourseValues],
) -> dict[str, str | list[str]]:
    """
    Parses attributes of the course.

    Args:
        course (Mapping[str, CourseValues]): The course object.

    Returns:
        dict[str, str | list[str]]: The attributes of the course.
    """
    hass_code: list[str] = list(
        filter(
            lambda x: x != "X",
            (x[-1] for x in str(course.get("hass_attribute", "X")).split(",")),
        )
    )
    comms_code: str = str(course.get("communication_requirement", ""))
    gir_attr: str = str(course.get("gir_attribute", ""))

    return {"hass": hass_code, "comms": comms_code, "gir": gir_attr}


def parse_terms(
    course: Mapping[str, CourseValues],
) -> dict[str, list[str]]:
    """
    Parses the terms of the course.

    Args:
        course (Mapping[str, CourseValues]): The course object.

    Returns:
        dict[str, list[str]]: The parsed terms, stored in the key "terms".
    """
    terms = [
        name
        for name, attr in [
            ("FA", "offered_fall"),
            ("JA", "offered_IAP"),
            ("SP", "offered_spring"),
            ("SU", "offered_summer"),
        ]
        if course[attr]
    ]
    return {"terms": terms}


def parse_prereqs(
    course: Mapping[str, CourseValues],
) -> dict[str, str]:
    """
    Parses prerequisites from the course.

    Args:
        course (Mapping[str, CourseValues]): The course object.

    Returns:
        dict[str, str]: The parsed prereqs, in the key "prereqs".
    """
    prereqs: str = course.get("prerequisites", "")  # type: ignore
    for gir, gir_rw in GIR_REWRITE.items():
        prereqs = prereqs.replace(gir, gir_rw)
    if not prereqs:
        prereqs = "None"
    return {"prereqs": prereqs}


def get_course_data(
    courses: MutableMapping[str, Mapping[str, CourseValues]],
    course: Mapping[str, CourseValues],
    term: Term,
) -> bool:
    """
    Parses a course from the Fireroad API, and puts it in courses. Skips the
    courses that are not offered in the current term. Returns False if skipped,
    True otherwise. The `courses` variable is modified in place.

    Args:
        courses (MutableMapping[str, Mapping[str, CourseValues]]):
            The list of courses.
        course (Mapping[str, CourseValues]):
            The course in particular.
        term (Term): The current term (fall, IAP, or spring).

    Returns:
        bool: Whether the course was entered into courses.
    """
    course_code: str = course["subject_id"]  # type: ignore
    course_num, course_class = course_code.split(".")
    raw_class: dict[
        str,
        str
        | bool
        | float
        | int
        | dict[str, tuple[int, int]]
        | list[str]
        | list[RawSection],
    ] = {
        "number": course_code,
        "course": course_num,
        "subject": course_class,
    }

    # terms, prereqs
    raw_class.update(parse_terms(course))
    raw_class.update(parse_prereqs(course))

    if term.name not in raw_class["terms"]:  # type: ignore
        return False

    has_schedule = True

    # tba, sectionKinds, lectureSections, recitationSections, labSections,
    # designSections, lectureRawSections, recitationRawSections, labRawSections,
    # designRawSections
    try:
        if any(f"schedule_{t.value}" in course for t in Term):
            # This course has schedule information by term,
            # so look up the one for this term
            raw_class.update(
                parse_schedule(course[f"schedule_{term.value}"])  # type: ignore
            )
        else:
            # Fall back to general quarter information
            raw_class.update(parse_schedule(course["schedule"]))  # type: ignore
    except KeyError:
        has_schedule = False
    except (ValueError, AssertionError) as val_err:
        # if we can't parse the schedule, warn
        # NOTE: parse_schedule will raise a ValueError
        print(f"Can't parse schedule {course_code}: {val_err!r}")
        has_schedule = False

    if not has_schedule:
        raw_class.update(
            {
                "tba": False,
                "sectionKinds": [],
                "lectureSections": [],
                "recitationSections": [],
                "labSections": [],
                "designSections": [],
                "lectureRawSections": [],
                "recitationRawSections": [],
                "labRawSections": [],
                "designRawSections": [],
            }
        )

    # hassH, hassA, hassS, hassE, cih, cihw, rest, lab, partLab
    raw_class.update(parse_attributes(course))
    try:
        raw_class.update(
            {
                "lectureUnits": course["lecture_units"],
                "labUnits": course["lab_units"],
                "preparationUnits": course["preparation_units"],
                "level": course["level"],
                "isVariableUnits": course["is_variable_units"],
                "same": ", ".join(course.get("joint_subjects", [])),  # type: ignore
                "meets": ", ".join(
                    course.get("meets_with_subjects", [])  # type: ignore
                ),
            }
        )
    except KeyError as key_err:
        print(f"Can't parse {course_code}: {key_err!r}")
        return False
    # This should be the case with variable-units classes, but just to make
    # sure.
    if raw_class["isVariableUnits"]:
        assert raw_class["lectureUnits"] == 0
        assert raw_class["labUnits"] == 0
        assert raw_class["preparationUnits"] == 0

    # Get quarter info if available
    raw_class.update(parse_quarter_info(course, term))

    raw_class.update(
        {
            "description": course.get("description", ""),
            "name": course.get("title", ""),
            "inCharge": ",".join(course.get("instructors", [])),  # type: ignore
            "virtualStatus": course.get("virtual_status", "") == "Virtual",
        }
    )

    # nonext, repeat, url, final, half, limited are from catalog.json, not here

    if "old_id" in course:
        raw_class["oldNumber"] = course["old_id"]

    raw_class.update(
        {
            "rating": course.get("rating", 0),
            "hours": course.get("in_class_hours", 0)
            + course.get("out_of_class_hours", 0),  # type: ignore
            "size": course.get("enrollment_number", 0),
        }
    )

    courses[course_code] = raw_class  # type: ignore
    return True


@lru_cache(maxsize=None)
def get_raw_data() -> Any:
    """
    Obtains raw data directly from the Fireroad API.
    Helper function for run().

    Returns:
        Any: The raw data from the Fireroad API.

    Raises:
        FETCH_ERRORS: If the request fails after RETRIES attempts.
        AssertionError: If the function reaches an unreachable state.
    """
    request = Request(URL, headers={"Accept-Encoding": "gzip"})

    for attempt in range(RETRIES):
        try:
            with urlopen(request, timeout=60) as raw_data_req:
                body = raw_data_req.read()
                if raw_data_req.headers.get("Content-Encoding") == "gzip":
                    body = gzip.decompress(body)
            return json.loads(body.decode("utf-8"))
        except FETCH_ERRORS as err:
            if attempt == RETRIES - 1:
                raise
            print(f"Fireroad fetch failed ({err!r}), retrying...")
            time.sleep(2**attempt)

    assert False, "this should be unreachable"


def run(sem_term: Literal["sem", "presem"]) -> None:
    """
    The main entry point. All data is written to `fireroad.json`.
    If sem_term = "sem", looks at semester term (fall/spring).
    If sem_term = "presem", looks at pre-semester term (summer/IAP)

    Args:
        sem_term (Literal["sem", "presem"]): whether to look at the
            semester or the pre-semester term.
    """
    fname = f"fireroad-{sem_term}.json"
    fname = os.path.join(os.path.dirname(__file__), fname)

    try:
        data = get_raw_data()
    except FETCH_ERRORS:
        print("Unable to scrape FireRoad data.")
        if not os.path.exists(fname):
            with open(fname, "w", encoding="utf-8") as fireroad_file:
                json.dump({}, fireroad_file)
        return

    courses: MutableMapping[str, Mapping[str, CourseValues]] = {}
    term = url_name_to_term(get_term_info(sem_term)["urlName"])
    missing = 0

    for course in data:
        included = get_course_data(courses, course, term)
        if not included:
            missing += 1

    with open(fname, "w", encoding="utf-8") as fireroad_file:
        json.dump(courses, fireroad_file)
    print(f"Got {len (courses)} courses")
    print(f"Skipped {missing} courses that are not offered in the {term.value} term")


if __name__ == "__main__":
    run("sem")
    run("presem")
