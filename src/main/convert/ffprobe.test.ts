import { describe, expect, it } from 'vitest'
import { parseFfprobeOutput } from './ffprobe'

describe('parseFfprobeOutput', () => {
  it('parses duration, bitrate, and audio/video stream details', () => {
    const result = parseFfprobeOutput(
      JSON.stringify({
        format: { duration: '1.250', bit_rate: '812000' },
        streams: [
          {
            codec_type: 'video',
            codec_name: 'h264',
            width: 640,
            height: 360,
            bit_rate: '700000'
          },
          {
            codec_type: 'audio',
            codec_name: 'aac',
            sample_rate: '48000',
            channels: 2
          }
        ]
      })
    )

    expect(result).toEqual({
      durationSeconds: 1.25,
      bitrate: 812000,
      streams: [
        {
          type: 'video',
          codec: 'h264',
          width: 640,
          height: 360,
          bitrate: 700000,
          sampleRate: null,
          channels: null
        },
        {
          type: 'audio',
          codec: 'aac',
          width: null,
          height: null,
          bitrate: null,
          sampleRate: 48000,
          channels: 2
        }
      ]
    })
  })

  it('reports malformed JSON explicitly', () => {
    expect(() => parseFfprobeOutput('{bad json')).toThrow('FFprobe geçerli JSON çıktısı')
  })
})
