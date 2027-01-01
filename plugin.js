const {
    Plugin,
    PluginSettingTab,
    Setting,
    MarkdownRenderChild,
    MarkdownView
} = require("obsidian");

const {
    Decoration,
    ViewPlugin
} = require("@codemirror/view");

const DEFAULT_SETTINGS = {
    autoDetect: false
};

// Godot 4.8 关键字
const KEYWORDS = new Set(`
    extends class_name class static func
    var const signal enum await as is in
    not and or self super true false null
    breakpoint namespace trait yield
    PI INF NAN TAU
`.trim().split(/\s+/));

// 流程控制
const CONTROL_FLOW = new Set(`
    if elif else for while break continue
    match when pass return
`.trim().split(/\s+/));

// 内置数据类型
const BASE_TYPES = new Set(`
    void Variant bool int float String
    Vector2 Vector2i Vector3 Vector3i
    Vector4 Vector4i Rect2 Rect2i
    Transform2D Transform3D Projection
    Plane Quaternion AABB Basis Color
    StringName NodePath RID Object
    Callable Signal Dictionary Array
    PackedByteArray PackedInt32Array
    PackedInt64Array PackedFloat32Array
    PackedFloat64Array PackedStringArray
    PackedVector2Array PackedVector3Array
    PackedVector4Array PackedColorArray
`.trim().split(/\s+/));

// 常用 Godot 引擎类型
const ENGINE_TYPES = new Set(`
    Node Node2D Node3D CanvasItem
    CharacterBody2D CharacterBody3D
    RigidBody2D RigidBody3D
    StaticBody2D StaticBody3D
    PhysicsBody2D PhysicsBody3D
    Area2D Area3D
    CollisionShape2D CollisionShape3D
    CollisionObject2D CollisionObject3D
    CollisionPolygon2D CollisionPolygon3D
    Sprite2D Sprite3D
    AnimatedSprite2D AnimatedSprite3D
    AnimationPlayer AnimationTree Animation
    AnimationNode AnimationLibrary
    Camera2D Camera3D
    Timer SceneTree SceneTreeTimer
    PackedScene Resource RefCounted
    ResourceLoader ResourceSaver
    Input InputEvent InputMap
    InputEventKey InputEventMouseButton
    InputEventMouseMotion InputEventAction
    Engine OS ProjectSettings
    DisplayServer RenderingServer
    PhysicsServer2D PhysicsServer3D
    AudioServer AudioStream
    AudioStreamPlayer AudioStreamPlayer2D
    AudioStreamPlayer3D
    Control Button Label RichTextLabel
    TextureRect ColorRect Panel Container
    VBoxContainer HBoxContainer
    GridContainer MarginContainer
    ScrollContainer LineEdit TextEdit
    ProgressBar TextureProgressBar
    TextureButton CanvasLayer
    TileMap TileMapLayer TileSet
    RayCast2D RayCast3D
    ShapeCast2D ShapeCast3D
    NavigationAgent2D NavigationAgent3D
    NavigationRegion2D NavigationRegion3D
    NavigationServer2D NavigationServer3D
    Path2D Path3D PathFollow2D PathFollow3D
    Marker2D Marker3D
    Line2D Polygon2D
    Mesh MeshInstance2D MeshInstance3D
    StandardMaterial3D ShaderMaterial
    Shader Material Texture Texture2D
    Texture3D Image ImageTexture
    World2D World3D WorldEnvironment
    Environment DirectionalLight3D
    OmniLight3D PointLight2D
    GPUParticles2D GPUParticles3D
    CPUParticles2D CPUParticles3D
    Tween RandomNumberGenerator
    FileAccess DirAccess JSON Time
    HTTPRequest HTTPClient
    Window Viewport SubViewport
    MultiplayerAPI MultiplayerPeer
    ENetMultiplayerPeer
    EditorPlugin EditorInterface
    Script GDScript
`.trim().split(/\s+/));

// Godot 内置全局函数
const GLOBAL_FUNCTIONS = new Set(`
    print prints printt printerr print_rich
    print_debug push_error push_warning
    assert preload load
    len range typeof type_string
    is_instance_valid is_instance_of
    str var_to_str str_to_var
    abs absi absf ceil ceilf ceili
    floor floorf floori round roundf roundi
    clamp clampf clampi
    min max minf maxf mini maxi
    lerp lerpf lerp_angle inverse_lerp
    remap move_toward
    sin cos tan asin acos atan atan2
    sinh cosh tanh sqrt pow exp log
    deg_to_rad rad_to_deg
    sign signf signi
    randomize randf randi
    randf_range randi_range seed
    wrap wrapf wrapi
    smoothstep snapped snappedf snappedi
    is_equal_approx is_zero_approx
    is_nan is_inf
    instance_from_id weakref
    get_stack print_stack
`.trim().split(/\s+/));

let MEMBER_DATABASE = {};

// 判断代码是否为 GDScript
function detectGDScript(source) {

    const patterns = [
        /^\s*extends\s+\w+/m,
        /^\s*class_name\s+\w+/m,
        /^\s*@export\b/m,
        /^\s*@onready\b/m,
        /^\s*@tool\b/m,
        /^\s*func\s+_ready\s*\(/m,
        /^\s*func\s+_process\s*\(/m,
        /^\s*func\s+_physics_process\s*\(/m,
        /^\s*func\s+_input\s*\(/m
    ];

    if (patterns.some(pattern => pattern.test(source))) {
        return true;
    }

    return (
        /^\s*func\s+\w+\s*\(/m.test(source) &&
        /^\s*(var|const|signal)\s+\w+/m.test(source)
    );
}

// GDScript 词法分析器
function tokenize(source, emit) {

    const members = new Set();

    // 获取继承类型
    let parent = /^extends[ \t]+(\w+)/m
        .exec(source)?.[1];

    const visited = new Set();

    while (
        parent &&
        !visited.has(parent) &&
        Object.prototype.hasOwnProperty.call(
            MEMBER_DATABASE,
            parent
        )
    ) {

        visited.add(parent);

        const [next, ...properties] =
            MEMBER_DATABASE[parent];

        for (const property of properties) {
            members.add(property);
        }

        parent = next;
    }

    // 识别当前脚本中的成员变量
    const memberRegex =
        /^(?:@\w+(?:\([^\n]*?\))?[ \t]+)*(?:var|const|signal)\s+([\p{L}_][\p{L}\p{N}_]*)/gmu;

    for (const match of source.matchAll(memberRegex)) {
        members.add(match[1]);
    }

    const regex =
        /#.*|[$%](?:\w+[\w/]*|"[^"\n]*"|'[^'\n]*')|@\w+|[&^r]?(?:"""|'''|"|')|0[xX][\da-fA-F_]+|0[bB][01_]+|(?:\d[\d_]*(?:\.[\d_]*)?|\.\d[\d_]*)(?:[eE][+-]?[\d_]+)?|[\p{L}_][\p{L}\p{N}_]*|[^\s]/gu;

    let match;
    let previous = "";

    while ((match = regex.exec(source))) {

        const token = match[0];
        const start = match.index;

        let type = "text";

        // 注释
        if (token.startsWith("#")) {

            type = token.startsWith("##")
                ? "doc"
                : "comment";
        }

        // 节点引用
        else if (
            /^[$%]./.test(token) &&
            !(
                token[0] === "%" &&
                /[\w)\]]/.test(source[start - 1] || "")
            )
        ) {

            type = "node";
        }

        // 普通字符串、多行字符串、StringName、NodePath
        else if (/["']/.test(token)) {

            const quote = token.replace(/^[r&^]/, "");

            let position = regex.lastIndex;

            while (position < source.length) {

                if (source.startsWith(quote, position)) {

                    position += quote.length;
                    break;
                }

                if (
                    quote.length === 1 &&
                    source[position] === "\n"
                ) {
                    break;
                }

                position += source[position] === "\\"
                    ? 2
                    : 1;
            }

            regex.lastIndex = Math.min(
                source.length,
                position
            );

            if (token[0] === "&") {
                type = "name";
            }

            else if (token[0] === "^") {
                type = "path";
            }

            else {
                type = "str";
            }

            // Godot 4.8 字符串占位符
            const stringContent = source.slice(
                start,
                regex.lastIndex
            );

            const placeholderRegex =
                /%%|%[-+0-9.* ]*[cdfosvxX]|\{[\w.]*\}/g;

            let cursor = start;

            for (
                const hit of
                stringContent.matchAll(placeholderRegex)
            ) {

                const offset = start + hit.index;

                if (cursor < offset) {
                    emit(cursor, offset, type);
                }

                cursor = offset + hit[0].length;

                emit(
                    offset,
                    cursor,
                    "placeholder"
                );
            }

            if (cursor > start) {

                if (cursor < regex.lastIndex) {
                    emit(
                        cursor,
                        regex.lastIndex,
                        type
                    );
                }

                previous = token;
                continue;
            }
        }

        // 注解
        else if (token.startsWith("@")) {
            type = "ann";
        }

        // 数字
        else if (/^[.\d]?\d/.test(token)) {
            type = "num";
        }

        // 运算符和标点
        else if (!/^[\p{L}_]/u.test(token)) {
            type = "op";
        }

        // 函数定义
        else if (previous === "func") {
            type = "def";
        }

        // Getter 和 Setter
        else if (token === "get" || token === "set") {
            type = "fn";
        }

        // 全局特殊函数
        else if (
            token === "preload" ||
            token === "assert"
        ) {
            type = "global";
        }

        // 流程控制
        else if (CONTROL_FLOW.has(token)) {
            type = "flow";
        }

        // 关键字
        else if (KEYWORDS.has(token)) {
            type = "kw";
        }

        // 内置数据类型
        else if (BASE_TYPES.has(token)) {
            type = "base";
        }

        // 引擎类
        else if (ENGINE_TYPES.has(token)) {
            type = "engine";
        }

        // 函数调用
        else if (
            /^[ \t]*\(/.test(
                source.slice(regex.lastIndex)
            )
        ) {

            type = (
                previous !== "." &&
                GLOBAL_FUNCTIONS.has(token)
            )
                ? "global"
                : "fn";
        }

        // 成员变量
        else if (
            previous === "." ||
            members.has(token)
        ) {
            type = "member";
        }

        emit(start, regex.lastIndex, type);

        previous = token;
    }
}

// 阅读模式高亮
function highlightReadingView(element, autoDetect, context) {

    const codeBlocks =
        element.querySelectorAll("pre > code");

    for (const code of codeBlocks) {

        const classes = [
            ...code.classList,
            ...code.parentElement.classList
        ];

        const language = classes
            .find(name => name.startsWith("language-"))
            ?.slice(9)
            .toLowerCase();

        const source = code.textContent || "";

        if (language) {

            if (!["gdscript", "gd"].includes(language)) {
                continue;
            }
        }

        else if (
            !autoDetect ||
            !detectGDScript(source)
        ) {
            continue;
        }

        const doc = code.ownerDocument;
        const fragment = doc.createDocumentFragment();

        let cursor = 0;

        tokenize(source, (start, end, type) => {

            fragment.append(
                source.slice(cursor, start)
            );

            const span = doc.createElement("span");

            span.className = "gdc-" + type;

            span.textContent = source.slice(start, end);

            fragment.append(span);

            cursor = end;
        });

        fragment.append(source.slice(cursor));

        code.replaceChildren(fragment);

        code.classList.add("gdc-code");
        code.parentElement.classList.add("gdc-block");

        // Prism may replace these spans after the Markdown processor finishes.
        // Only watch this block until Obsidian completes its first highlight.
        if (context && language && !code.classList.contains("is-loaded")) {
            const child = new MarkdownRenderChild(code);
            const observer = new doc.defaultView.MutationObserver(() => {
                if (!code.classList.contains("is-loaded")) return;
                observer.disconnect();
                if (code.parentElement && code.textContent === source &&
                    !code.querySelector('span[class^="gdc-"]')) {
                    highlightReadingView(code.parentElement, false);
                }
            });
            observer.observe(code, {
                attributes: true, attributeFilter: ["class"], childList: true
            });
            child.register(() => observer.disconnect());
            context.addChild(child);
        }
    }
}

// 扫描 Markdown 代码块
function scanCodeBlocks(
    document,
    autoDetect,
    emit,
    emitLine
) {

    let fence = null;

    for (
        let index = 1;
        index <= document.lines;
        index++
    ) {

        const line = document.line(index);

        if (!fence) {

            const match =
                /^ {0,3}(`{3,}|~{3,})\s*(.*)$/
                    .exec(line.text);

            if (match) {

                fence = {
                    marker: match[1],

                    language: match[2]
                        .trim()
                        .split(/\s/)[0]
                        .toLowerCase(),

                    start: line.to + 1
                };
            }
        }

        else if (
            /^ {0,3}(`+|~+)\s*$/.test(line.text) &&
            line.text.trim().startsWith(fence.marker)
        ) {

            const {
                language,
                start
            } = fence;

            if (
                ["gdscript", "gd"].includes(language) ||
                (!language && autoDetect)
            ) {

                const source = document.sliceString(
                    start,
                    line.from
                );

                if (
                    language ||
                    detectGDScript(source)
                ) {

                    const firstLine =
                        document.lineAt(start).number;

                    for (
                        let n = firstLine;
                        n < index;
                        n++
                    ) {

                        emitLine(
                            document.line(n).from
                        );
                    }

                    tokenize(
                        source,
                        (a, b, type) => {

                            emit(
                                start + a,
                                start + b,
                                type
                            );
                        }
                    );
                }
            }

            fence = null;
        }
    }
}

// 编辑器实时高亮
function createEditorExtension(autoDetect) {

    function buildDecorations(view) {

        const decorations = [];

        scanCodeBlocks(

            view.state.doc,

            autoDetect,

            (start, end, type) => {

                if (start >= end) return;

                const mark = Decoration.mark({
                    class: "gdc-" + type
                });

                decorations.push(
                    mark.range(start, end)
                );
            },

            position => {

                const line = Decoration.line({
                    class: "gdc-line"
                });

                decorations.push(
                    line.range(position)
                );
            }
        );

        return Decoration.set(
            decorations,
            true
        );
    }

    return ViewPlugin.fromClass(

        class {

            constructor(view) {

                this.decorations =
                    buildDecorations(view);
            }

            update(update) {

                if (update.docChanged) {

                    this.decorations =
                        buildDecorations(
                            update.view
                        );
                }
            }
        },

        {
            decorations: value => value.decorations
        }
    );
}

// 插件设置页面
class GDScriptSettingTab extends PluginSettingTab {

    constructor(app, plugin) {

        super(app, plugin);

        this.plugin = plugin;
    }

    display() {

        const {
            containerEl
        } = this;

        containerEl.empty();

        const isChinese =
            document.documentElement.lang
                .startsWith("zh") ||
            navigator.language.startsWith("zh");

        new Setting(containerEl)

            .setName(
                isChinese
                    ? "自动识别无标签代码块"
                    : "Detect untagged code blocks"
            )

            .setDesc(
                isChinese
                    ? "根据 GDScript 语法特征自动识别未指定语言的代码块，可能存在误判。"
                    : "Detect GDScript syntax in untagged code blocks. False positives are possible."
            )

            .addToggle(toggle =>

                toggle
                    .setValue(
                        this.plugin.settings.autoDetect
                    )

                    .onChange(async value => {

                        this.plugin.settings.autoDetect =
                            value;

                        await this.plugin.saveSettings();
                    })
            );
    }
}

// 插件入口
module.exports = class GDScriptColorizer extends Plugin {

    async onload() {

        this.settings = Object.assign(
            {},
            DEFAULT_SETTINGS,
            await this.loadData()
        );

        await this.loadSymbols();

        this.editorExtensions = [
            createEditorExtension(
                this.settings.autoDetect
            )
        ];

        this.registerEditorExtension(
            this.editorExtensions
        );

        this.registerMarkdownPostProcessor(
            (element, context) => highlightReadingView(element, this.settings.autoDetect, context),
            1000
        );

        this.addSettingTab(
            new GDScriptSettingTab(
                this.app,
                this
            )
        );
    }

    // 加载可选的完整 Godot 数据库
    async loadSymbols() {

        try {

            const data = require("./symbols.json");
            for (const name of data.classes || []) {
                ENGINE_TYPES.add(name);
            }

            for (
                const name of
                data.builtin_classes || []
            ) {
                BASE_TYPES.add(name);
            }

            for (const name of data.functions || []) {
                GLOBAL_FUNCTIONS.add(name);
            }

            MEMBER_DATABASE = data.members || {};

        } catch (error) {

            console.warn(
                "GDScript Colorizer: Could not load symbols.json",
                error
            );
        }
    }

    async saveSettings() {

        await this.saveData(this.settings);

        this.editorExtensions[0] =
            createEditorExtension(
                this.settings.autoDetect
            );

        this.app.workspace.updateOptions();

        this.app.workspace.iterateAllLeaves(leaf => {

            if (leaf.view instanceof MarkdownView) {

                leaf.view.previewMode
                    ?.rerender?.(true);
            }
        });
    }
};