'use client'

import { useMemo, useState } from 'react'
import Image from 'next/image'
import { useRouter } from 'next/navigation'

import {
  IconCheck as Check,
  IconChevronDown as ChevronDown
} from '@tabler/icons-react'

import {
  MODEL_SELECTION_COOKIE,
  serializeModelSelectionCookie
} from '@/lib/config/model-selection-cookie'
import { ModelSelectorData } from '@/lib/types/model-selector'
import { Model } from '@/lib/types/models'
import { cn } from '@/lib/utils'
import { setCookie } from '@/lib/utils/cookies'

import { Button } from './ui/button'
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList
} from './ui/command'
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover'

function modelKey(model: Model): string {
  return `${model.providerId}:${model.id}`
}

function friendlyModelName(model: Model): string {
  let name = (model.name || model.id || '').trim()
  const rawId = (model.id || '').trim()

  // If we got a raw OpenRouter-style id (provider/model:tag), prettify it.
  if (name === rawId || name.includes('/')) {
    name = rawId.split('/').pop() || rawId
    name = name.replace(/:free$/i, '').replace(/[-_]/g, ' ')
    name = name.replace(/\b(a\d+b)\b/gi, m => m.toUpperCase()) // a4b -> A4B
    name = name.replace(/\s+/g, ' ').trim()
    // Title-case-ish common tokens
    name = name.replace(/\b\w/g, c => c.toUpperCase()).replace(/\bGlm\b/g,'GLM').replace(/\bGpt\b/g,'GPT').replace(/\bVl\b/g,'VL')
    return name || rawId
  }

  // Remove provider prefix like "Google: " (only when followed by space)
  name = name.replace(/^[^:]+:\s+/, '')
  // Remove "(free)" / "[free]" markers and :free suffix
  name = name.replace(/\s*[\(\[]free[\)\]]\s*/ig, '').replace(/:free$/i,'').trim()
  name = name.replace(/\s+/g, ' ').trim()
  // Keep short if very long
  if (name.length > 28) {
    const cut = name.split(/\s+(?:Instruct|Preview|Thinking|Latest|\bit\b)/i)[0].trim()
    name = (cut && cut.length >= 6 ? cut : name).slice(0, 28).trim()
  }
  return name || rawId || model.name
}

const PROVIDER_LOGO_BY_ID: Record<string, string> = {
  openai: '/providers/logos/openai.svg',
  anthropic: '/providers/logos/anthropic.svg',
  google: '/providers/logos/google.svg',
  gateway: '/providers/logos/gateway.svg',
  'openai-compatible': '/providers/logos/openai-compatible.svg',
  ollama: '/providers/logos/ollama.svg'
}

function ProviderLogo({ providerId }: { providerId: string }) {
  const logoSrc = PROVIDER_LOGO_BY_ID[providerId]
  if (!logoSrc) {
    return <span className="size-4 rounded-full bg-muted-foreground/30" />
  }

  return (
    <Image
      src={logoSrc}
      alt={`${providerId} logo`}
      width={16}
      height={16}
      className="size-4 shrink-0 object-contain"
    />
  )
}

interface ModelSelectorClientProps {
  data: ModelSelectorData
}

export function ModelSelectorClient({ data }: ModelSelectorClientProps) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [selectedModelKey, setSelectedModelKey] = useState<string>(
    data.selectedModelKey
  )

  const providerEntries = useMemo(
    () =>
      Object.entries(data.modelsByProvider).sort(([providerA], [providerB]) =>
        providerA.localeCompare(providerB)
      ),
    [data.modelsByProvider]
  )

  const selectableModels = useMemo(
    () => providerEntries.flatMap(([, models]) => models),
    [providerEntries]
  )

  const selectableByKey = useMemo(
    () =>
      Object.fromEntries(
        selectableModels.map(model => [modelKey(model), model])
      ) as Record<string, Model>,
    [selectableModels]
  )

  const selectedModel = selectableByKey[selectedModelKey]

  if (!data.enabled) {
    return null
  }

  if (!data.hasAvailableModels) {
    return (
      <Button
        variant="outline"
        className="h-auto gap-1 rounded-full border-none bg-muted px-3 py-2 text-sm shadow-none transition-[background-color,color,box-shadow,transform]"
        disabled
        title="No enabled models are available"
      >
        <span className="truncate max-w-52 text-xs font-medium">
          No enabled model available
        </span>
      </Button>
    )
  }

  if (!selectedModel) {
    return null
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          aria-expanded={open}
          className="h-auto min-w-0 max-w-[11rem] gap-1 rounded-full border-none bg-muted px-2.5 py-2 text-sm shadow-none transition-[background-color,color,box-shadow,transform] sm:max-w-[13rem] sm:px-3"
          title={selectedModel.name}
        >
          <ProviderLogo providerId={selectedModel.providerId} />
          <span className="truncate text-xs font-medium">
            {friendlyModelName(selectedModel)}
          </span>
          <ChevronDown
            className={cn(
              'ml-0.5 h-3 w-3 shrink-0 opacity-50 transition-transform duration-[160ms] ease-[var(--motion-ease-out)]',
              open && 'rotate-180'
            )}
          />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[300px] p-0" align="end" sideOffset={6}>
        <Command>
          <CommandInput placeholder="Search models..." />
          <CommandList>
            <CommandEmpty>No model found.</CommandEmpty>
            {providerEntries.map(([provider, models]) => (
              <CommandGroup key={provider} heading={provider === 'openai-compatible' ? 'OpenRouter' : provider}>
                {models.map(model => {
                  const value = modelKey(model)
                  const isSelected = selectedModelKey === value
                  return (
                    <CommandItem
                      key={value}
                      value={`${value} ${model.name} ${provider}`}
                      onSelect={() => {
                        const nextModel = selectableByKey[value]
                        if (!nextModel) {
                          return
                        }

                        setSelectedModelKey(value)
                        setCookie(
                          MODEL_SELECTION_COOKIE,
                          serializeModelSelectionCookie({
                            providerId: nextModel.providerId,
                            modelId: nextModel.id
                          })
                        )
                        setOpen(false)
                        router.refresh()
                      }}
                      className="cursor-pointer"
                    >
                      <Check
                        className={cn(
                          'h-4 w-4',
                          isSelected ? 'opacity-100' : 'opacity-0'
                        )}
                      />
                      <ProviderLogo providerId={model.providerId} />
                      <span className="truncate" title={model.name}>{friendlyModelName(model)}</span>
                    </CommandItem>
                  )
                })}
              </CommandGroup>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}
