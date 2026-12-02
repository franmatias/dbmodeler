<script setup lang="ts">
import { ref, useId } from 'vue'
import { CircleHelp, X } from 'lucide-vue-next'
import type { Attribute } from '../../domain/model/project'
import AttributeSymbol from './AttributeSymbol.vue'
import CrowFoot from './CrowFoot.vue'

const dialog = ref<HTMLDialogElement>()
const titleId = useId()
const base: Attribute = { id: '', name: '', kind: 'simple', isKey: false, isOptional: false, isUnique: false, isMultivalued: false }
const symbols = [
  { label: 'Simple', text: 'Contiene un valor indivisible en el modelo, como el nombre.', style: {} },
  { label: 'Clave', text: 'Identifica la entidad. Varios atributos marcados pueden formar una clave compuesta.', style: { isKey: true } },
  { label: 'Único', text: 'Su valor no se repite, pero no tiene por qué ser el identificador principal.', style: { isUnique: true } },
  { label: 'Opcional', text: 'El atributo puede quedar sin valor. Se indica con un signo de interrogación.', style: { isOptional: true } },
  { label: 'Multivaluado', text: 'Puede haber varios valores por entidad, como los teléfonos. Se dibuja con doble contorno.', style: { isMultivalued: true } },
  { label: 'Derivado', text: 'Se calcula a partir de otros datos, como la edad a partir de la fecha de nacimiento. Tiene contorno discontinuo.', style: { kind: 'derived' } },
  { label: 'Compuesto', text: 'Se desglosa en subatributos, como calle y localidad dentro de dirección.', style: { kind: 'composite' } },
] as const
const multiplicities = [
  { min: 0, max: 1, pair: '(0, 1)', reading: 'Cero o uno' },
  { min: 1, max: 1, pair: '(1, 1)', reading: 'Exactamente uno' },
  { min: 0, max: 'N', pair: '(0, N)', reading: 'Cero o muchos' },
  { min: 1, max: 'N', pair: '(1, N)', reading: 'Uno o muchos' },
] as const
</script>

<template>
  <button type="button" class="button help-trigger" aria-haspopup="dialog" aria-label="Ayuda rápida" @click="dialog?.showModal()">
    <CircleHelp :size="17" /> <span>Ayuda</span>
  </button>
  <dialog ref="dialog" class="dialog quick-help" :aria-labelledby="titleId">
    <header>
      <h2 :id="titleId">Ayuda rápida de modelado</h2>
      <button type="button" class="icon-button" aria-label="Cerrar ayuda" @click="dialog?.close()"><X :size="19" /></button>
    </header>
    <section>
      <h3>Entidades, relaciones y jerarquías</h3>
      <p>Un rectángulo es una entidad y un rombo representa una relación. El doble contorno distingue una entidad débil o su relación de identificación. En una jerarquía, <strong>d</strong> indica subtipos disjuntos y <strong>o</strong> indica que pueden solaparse. La doble línea hacia el supertipo indica especialización total.</p>
    </section>
    <section>
      <h3>Cardinalidad</h3>
      <p>Lee el mínimo y el máximo de cada extremo por separado. El círculo indica mínimo cero y la barra interior, mínimo uno. Junto al rectángulo, una barra indica máximo uno y la pata de gallo, muchos.</p>
      <table class="help-table">
        <thead><tr><th scope="col">Símbolo</th><th scope="col">Par</th><th scope="col">Lectura</th></tr></thead>
        <tbody>
          <tr v-for="row in multiplicities" :key="row.pair">
            <td><svg viewBox="0 0 52 24" aria-hidden="true"><g transform="translate(6 12)">
              <line x2="41" stroke="var(--line)" /><CrowFoot :min="row.min" :max="row.max" />
            </g></svg></td>
            <td>{{ row.pair }}</td><td>{{ row.reading }}</td>
          </tr>
        </tbody>
      </table>
      <p><strong>Ejemplo.</strong> Cada pedido corresponde a un solo cliente. Un cliente puede tener cero o muchos pedidos. Usa <strong>Restricciones exactas</strong> si quieres precisar un límite como <strong>(2, 5)</strong>. Un límite sin especificar queda sin marca.</p>
    </section>
    <section>
      <h3>Atributos compactos</h3>
      <dl class="help-symbols">
        <div v-for="symbol in symbols" :key="symbol.label">
          <dt><svg viewBox="-65 -15 135 30" role="img" :aria-label="symbol.label"><g class="chen-attribute">
            <AttributeSymbol :attribute="{ ...base, ...symbol.style }" :label="symbol.label" compact />
          </g></svg></dt>
          <dd>{{ symbol.text }}</dd>
        </div>
      </dl>
    </section>
    <section>
      <h3>Esquema relacional</h3>
      <p>Cada tabla contiene columnas. <strong>PK</strong> identifica una fila y <strong>FK</strong> referencia una clave de otra tabla o de la misma. Una clave compuesta utiliza varias columnas. Una relación N:M suele generar una tabla intermedia con dos claves foráneas.</p>
    </section>
  </dialog>
</template>
