

export const SortReducer = (state, action) => {
    switch(action.type) {
        case "setValue":
            return action.payload;
        default:
            return state;
    }
}