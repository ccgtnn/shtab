import { mount } from '@vue/test-utils'
import { defineComponent } from 'vue'
import { vi } from 'vitest'
import { authRepository, todayRepository, writeService } from '@/api'
import { useToday } from '../useToday'
import { snapshot } from './fixtures'
export const health = {
  bedMinute: 1380,
  wakeMinute: 1920,
  mood: 5,
  energy: 5,
  wellbeing: 5,
  efficiency: 5,
  note: '',
}
export function mockToday(data = snapshot()) {
  vi.mocked(authRepository.session).mockResolvedValue({ userId: 'fictional-user' })
  vi.mocked(writeService.flush).mockResolvedValue({ pending: false, errors: new Map() })
  vi.mocked(writeService.submit).mockResolvedValue({ pending: false })
  vi.mocked(todayRepository.load).mockImplementation(async (date) =>
    date ? { ...data, date } : data,
  )
  vi.mocked(todayRepository.compare).mockResolvedValue({
    mood: null,
    energy: null,
    wellbeing: null,
    efficiency: null,
    bedtime: null,
  })
}
export async function controller() {
  let vm!: ReturnType<typeof useToday>
  const w = mount(
    defineComponent({
      setup() {
        vm = useToday()
        return () => null
      },
    }),
  )
  for (let i = 0; i < 20; i++) await Promise.resolve()
  return { w, vm }
}
export const viewOptions = {
  global: {
    stubs: {
      RouterLink: { template: '<a><slot /></a>' },
      Sheet: {
        props: ['open', 'title'],
        template: '<section v-if="open" data-test-sheet><h2>{{ title }}</h2><slot /></section>',
      },
    },
  },
}
