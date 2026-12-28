const fs = require('fs')

const read = f => fs.readFileSync(f,'utf8')

const data = require('./symbols.json')

if (data.classes.length < 1000) {
    throw Error('Incomplete data')
}

const license = read('GODOT-LICENSE.txt')
    .split(/\r?\n/)
    .map(s=>'//'+s)
    .join('\n')

const src = read('plugin.js')

const key = 'require("./symbols.json")'

if (!src.includes(key)) {
    throw Error('Missing import')
}

fs.writeFileSync(
    'main.js',
    license+'\n'+src.replace(
        key,
        ()=>JSON.stringify(data)
    )
)
