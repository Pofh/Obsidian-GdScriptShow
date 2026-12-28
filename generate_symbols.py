import json
import urllib.request
import xml.etree.ElementTree as ET

from pathlib import Path


ROOT = Path(__file__).resolve().parent

GODOT_VERSION = "4.8-stable"

BASE_URL = (
    "https://raw.githubusercontent.com/"
    "godotengine/godot/"
    + GODOT_VERSION
)

API_URL = (
    "https://raw.githubusercontent.com/"
    "godotengine/godot-cpp/master/"
    "gdextension/extension_api-4-8.json"
)

GLOBAL_SCOPE_URL = (
    BASE_URL
    + "/doc/classes/@GlobalScope.xml"
)

GDSCRIPT_URL = (
    BASE_URL
    + "/modules/gdscript/doc_classes/@GDScript.xml"
)

LICENSE_URL = BASE_URL + "/LICENSE.txt"


def download(url):

    print("Downloading:", url)

    request = urllib.request.Request(
        url,
        headers={
            "User-Agent": "GDScript-Colorizer/1.1.0"
        }
    )

    with urllib.request.urlopen(
        request,
        timeout=60
    ) as response:

        return response.read().decode("utf-8")


def get_methods(xml_content):

    root = ET.fromstring(xml_content)

    return [
        method.get("name")
        for method in root.findall("methods/method")
        if method.get("name")
    ]


def generate():

    print("Godot 4.8 database generator")

    api = json.loads(download(API_URL))

    header = api["header"]

    if (
        header["version_major"] != 4
        or header["version_minor"] != 8
        or header["version_status"] != "stable"
    ):
        raise RuntimeError(
            "Unexpected Godot API version"
        )

    classes = [
        item["name"]
        for item in api["classes"]
    ]

    builtin_classes = [
        item["name"]
        for item in api["builtin_classes"]
    ]

    functions = []

    functions.extend(
        get_methods(download(GLOBAL_SCOPE_URL))
    )

    functions.extend(
        get_methods(download(GDSCRIPT_URL))
    )

    members = {}

    for item in api["classes"]:

        class_name = item["name"]

        parent = item.get("inherits")

        properties = []

        for category in [
            "properties",
            "signals",
            "constants"
        ]:

            for prop in item.get(category, []):

                name = prop.get("name", "")

                if name.isidentifier():

                    properties.append(name)

        members[class_name] = [
            parent,
            *properties
        ]

    database = {

        "classes": sorted(set(classes)),

        "builtin_classes": sorted(
            set(builtin_classes)
        ),

        "functions": sorted(set(functions)),

        "members": members
    }

    output = ROOT / "symbols.json"

    license_text = download(LICENSE_URL)

    (ROOT / "GODOT-LICENSE.txt").write_text(
        license_text,
        encoding="utf-8"
    )

    output.write_text(
        json.dumps(
            database,
            ensure_ascii=False,
            separators=(",", ":")
        ),
        encoding="utf-8"
    )

    print("Database generated successfully.")

    print("Classes:", len(classes))

    print(
        "Built-in classes:",
        len(builtin_classes)
    )

    print(
        "Global functions:",
        len(set(functions))
    )

    print("Output:", output)


if __name__ == "__main__":

    generate()