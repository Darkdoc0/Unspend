// The labelled sample statement, bundled so the landing page and the "use the sample" button share it.
import csv from '../../public/sample-statement.csv?raw';
import { detectSubscriptions, parseStatementCsv } from '../engine/detect.js';

export const sampleRows = parseStatementCsv(csv);
export const analyseSample = (corrections) => detectSubscriptions(sampleRows, { corrections });
