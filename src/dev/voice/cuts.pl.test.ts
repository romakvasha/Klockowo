import cuts from '../../speech/voice/manifests/pl.cuts.json?raw';
import recorded from '../../speech/voice/manifests/pl.json?raw';
import { cutsSuite } from './cutsSuite';

cutsSuite('pl', recorded, cuts);
