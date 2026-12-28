// What the plugin says of a file of the project.
export const problem = (file, what) => ({ level: 'problem', file, what })
export const warning = (file, what) => ({ level: 'warning', file, what })
export const hint = (file, what) => ({ level: 'hint', file, what })
