// Build a local map from Natural Earth boundaries. No client requests to a
// tile service, so the admin's viewport and session locations stay private.
import atlas from 'world-atlas/countries-50m.json' with {type:'json'}
import {feature} from 'topojson-client'
import {writeFileSync} from 'node:fs'
import {geoEquirectangular,geoPath} from 'd3-geo'

const width=7200,height=3600
// Clip at the antimeridian so islands on opposite sides of the map are
// never connected by a horizontal line through the rest of the world.
const project=geoEquirectangular().scale(width/(2*Math.PI)).translate([width/2,height/2])
const path=geoPath(project).digits(0)
const countries=feature(atlas,atlas.objects.countries).features
const shapes=countries.map(country=>'<path d="'+path(country)+'" vector-effect="non-scaling-stroke"/>').join('')
for(const [name,land,border] of [['world','#bfd7d3','#f8fcfc'],['world-night','#304b5a','#172d3c']]){
  writeFileSync('dist/panel/'+name+'.svg',
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+width+' '+height+'" preserveAspectRatio="none">'+
    '<title>Natural Earth</title><g fill="'+land+'" stroke="'+border+'" stroke-width=".7" stroke-linejoin="round" fill-rule="evenodd">'+shapes+'</g></svg>')
}
