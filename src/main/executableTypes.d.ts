declare module 'elfy' {
  export interface ElfProgramHeader {
    type?: string
    offset: number
    vaddr: number
    paddr: number
    filesz: number
    memsz: number
    flags: Record<string, boolean>
    align: number
  }

  export interface ElfSectionHeader {
    name?: string
    type?: string
    flags: Record<string, boolean>
    addr: number
    offset: number
    size: number
    link: number
    info: number
    addralign: number
    entsize: number
    data: Buffer
  }

  export interface ElfHeader {
    class: '32' | '64'
    endian: 'lsb' | 'msb'
    version: number
    osabi?: string
    abiversion?: number
    type?: string
    machine?: string
    entry: number
    phoff: number
    shoff: number
    flags: number
    ehsize: number
    phentsize: number
    phnum: number
    shentsize: number
    shnum: number
    shstrndx: number
    body: {
      programs: ElfProgramHeader[]
      sections: ElfSectionHeader[]
    }
  }

  export function parse(buf: Buffer): ElfHeader
}

declare module 'macho' {
  export interface MachOSection {
    sectname: string
    segname: string
    addr: number
    size: number
    offset: number
    align: number
    reloff: number
    nreloc: number
    flags: number
  }

  export interface MachOCommand {
    type?: string
    fileoff?: number
    name?: string
    segname?: string
    vmaddr?: number
    vmsize?: number
    fileoff_cmd?: number
    filesize?: number
    sections?: MachOSection[]
    dataoff?: number
    datasize?: number
  }

  export interface MachOHeader {
    bits: 32 | 64
    magic: number
    cpu: {
      type?: string
      subtype?: string
      endian: string
    }
    filetype?: string
    ncmds: number
    sizeofcmds: number
    flags: Record<string, boolean>
    cmds: MachOCommand[]
  }

  export function parse(buf: Buffer): MachOHeader
}
