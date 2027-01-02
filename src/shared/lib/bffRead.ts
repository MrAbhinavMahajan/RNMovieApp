import {z} from '@contracts';
import {bffRequest} from './bff';

// A request to the server whose response must match a schema. The arguments
// after the schema go to the request as they are.
export const bffRead = async <Schema extends z.ZodType>(
  schema: Schema,
  ...request: Parameters<typeof bffRequest>
): Promise<z.infer<Schema>> => schema.parse(await bffRequest(...request));
