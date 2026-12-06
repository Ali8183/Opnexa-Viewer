import { spawn } from 'node:child_process'

const [, , command, ...args] = process.argv
if (!command) {
  console.error('Kullanım: node scripts/run-without-run-as-node.mjs <komut> [...argümanlar]')
  process.exit(1)
}

const cleanEnv = { ...process.env }
delete cleanEnv.ELECTRON_RUN_AS_NODE

const child =
  process.platform === 'win32'
    ? spawn('cmd.exe', ['/d', '/s', '/c', command, ...args], {
        env: cleanEnv,
        stdio: 'inherit'
      })
    : spawn(command, args, {
        env: cleanEnv,
        stdio: 'inherit'
      })

child.on('error', (error) => {
  console.error(error)
  process.exit(1)
})

child.on('exit', (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal)
    return
  }
  process.exit(code ?? 0)
})
