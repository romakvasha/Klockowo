import cuts from '../../speech/voice/manifests/uk.cuts.json?raw';
import recorded from '../../speech/voice/manifests/uk.json?raw';
import { cutsSuite } from './cutsSuite';

cutsSuite('uk', recorded, cuts);
