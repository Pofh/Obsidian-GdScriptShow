# GDScript Colorizer

Godot 4.8 inspired syntax highlighting for Obsidian.

Developed by Biobo.

## Features

- Godot 4.8 default editor color palette
- Dark and light themes
- GDScript syntax highlighting
- Live Preview support
- Source Mode support
- Reading View support
- Automatic language detection
- Optional Godot class database
- Chinese and English settings
- Offline operation

## Usage

Create a fenced code block using `gdscript` or `gd`.

```gdscript
extends CharacterBody2D

@export var speed: float = 300.0

@onready var sprite: Sprite2D = $Sprite2D

func _ready() -> void:
    print("Hello Godot!")

func _physics_process(delta: float) -> void:

    var direction = Input.get_axis(
        "left",
        "right"
    )

    velocity.x = direction * speed

    move_and_slide()
```

预览对比
<img width="2108" height="714" alt="image" src="https://github.com/user-attachments/assets/f60d5d59-cbd8-4042-a13c-88a303e28798" />

## Installation

1. Open your Obsidian vault.
2. Navigate to `.obsidian/plugins/`.
3. Create a `gdscript-colorizer` folder.
4. Copy the following files into it.

- main.js
- manifest.json
- styles.css
- symbols.json (optional)

5. Restart Obsidian.
6. Enable GDScript Colorizer in Community Plugins.

## Complete Godot Database

Run the following command to generate the optional
Godot 4.8 symbol database.

```bash
python3 generate_symbols.py
```

This requires Python 3 and internet access during
database generation.

The installed plugin runs offline.

## Supported Languages

- gdscript
- gd

## Limitations

Syntax highlighting uses lexical analysis.

Project-specific classes and semantic information
may differ from the Godot editor.

Automatic detection may produce false positives.

## Credits

Color definitions are based on Godot Engine 4.8.

https://github.com/godotengine/godot

Godot is distributed under the MIT License.

This is an independent community project.

## License

MIT License

Copyright (c) Biobo
