import { Client } from "https://esm.sh/@gradio/client";

export async function predictCOPD(file) {
    const client = await Client.connect("Ayush-being-19/copd-care-api-cpu");
    const res = await client.predict(1, [file]);
    return res.data;
}

window.predictCOPD = predictCOPD;